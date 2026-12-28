<?php
declare(strict_types=1);

require_once __DIR__ . '/../common/api.php';
require_once __DIR__ . '/../common/db.php';
require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../../helpers/loan_rule.php';
require_once __DIR__ . '/../model/loan_create.php';

/** API màn hình Mượn sách (No11): tìm kiếm, xác nhận, lưu phiếu. Chỉ dành cho thủ thư. */
class LoanCreateController
{
    private const SEARCH_LIMIT = 20;
    private const NOTE_MAX_LENGTH = 500;
    // Ngắn hơn giới hạn chạy 30 giây của PHP để còn kịp trả thông báo thử lại.
    private const LOCK_WAIT_SECONDS = 5;

    private PDO $db;
    private LoanCreateModel $model;

    public function __construct(PDO $db, LoanCreateModel $model)
    {
        $this->db = $db;
        $this->model = $model;
    }

    public static function run(): void
    {
        start_auth_session();
        $admin = require_admin();
        $method = require_method(['GET', 'POST']);
        $controller = new self(db(), new LoanCreateModel(db()));

        if ($method === 'GET') {
            json_response(true, '', $controller->search($_GET));
        }

        // Tham số sai không được rơi xuống nhánh lưu phiếu.
        if (array_key_exists('validate_only', $_GET) && $_GET['validate_only'] !== '1') {
            throw new ApiException(422, 'Yêu cầu không hợp lệ.', ['validate_only' => 'Chỉ nhận giá trị 1.']);
        }
        $input = self::validate(read_json_body());
        if (isset($_GET['validate_only'])) {
            json_response(true, 'Thông tin hợp lệ.', $controller->confirm($input));
        }
        json_response(true, 'Đã lập phiếu mượn.', $controller->save($input, (int) $admin['id']), 201);
    }

    /**
     * Kiểm tra kiểu dữ liệu. Chỉ lấy bốn trường này từ client; ngày mượn, thủ thư,
     * hạn mức và tồn kho luôn do server quyết định.
     */
    public static function validate(array $body): array
    {
        $errors = [];
        $values = [];

        foreach (['user_id' => 'Hãy chọn bạn đọc.', 'book_id' => 'Hãy chọn sách.'] as $field => $message) {
            try {
                $values[$field] = positive_integer($body[$field] ?? null, $field);
            } catch (ApiException $exception) {
                $errors[$field] = $message;
            }
        }

        // Ngày rỗng hoặc sai dạng do loan_check_borrow() báo lỗi; ở đây chỉ chặn sai kiểu.
        $dueDate = $body['return_plan_date'] ?? '';
        if (!is_string($dueDate)) {
            $errors['return_plan_date'] = 'Hạn trả không hợp lệ.';
        }
        $values['return_plan_date'] = $dueDate;

        $note = $body['description'] ?? '';
        if (!is_string($note)) {
            $errors['description'] = 'Ghi chú phải là chuỗi ký tự.';
        } else {
            $note = trim($note);
            if (mb_strlen($note, 'UTF-8') > self::NOTE_MAX_LENGTH) {
                $errors['description'] = 'Không nhập quá 500 ký tự.';
            }
        }
        $values['description'] = $note === '' ? null : $note;

        if ($errors !== []) {
            throw new ApiException(422, 'Vui lòng kiểm tra thông tin mượn sách.', $errors);
        }
        return $values;
    }

    /** GET ?action=readers|books&q=... hoặc ?action=reader&id=... */
    public function search(array $query): array
    {
        $action = $query['action'] ?? null;
        if ($action === 'reader') {
            return $this->reader($query['id'] ?? null);
        }
        if (!in_array($action, ['readers', 'books'], true)) {
            throw new ApiException(422, 'Yêu cầu không hợp lệ.', ['action' => 'Dùng readers, reader hoặc books.']);
        }
        try {
            $keyword = search_keyword($query);
        } catch (ApiException $exception) {
            throw new ApiException(422, 'Từ khóa không hợp lệ.', ['q' => 'Nhập tối đa 100 ký tự.']);
        }

        $today = loan_today();
        if ($action === 'books') {
            $found = $this->model->searchBooks($keyword, self::SEARCH_LIMIT);
            return ['borrowed_date' => $today, 'items' => $found['rows'], 'total' => $found['total']];
        }

        $found = $this->model->searchReaders($keyword, self::SEARCH_LIMIT);
        $items = array_map(
            fn(array $row): array => self::readerData(loan_reader_summary($this->db, $row, $today)),
            $found['rows']
        );
        return ['borrowed_date' => $today, 'items' => $items, 'total' => $found['total']];
    }

    /** Đọc lại đúng một bạn đọc theo ID, với số liệu mượn tại thời điểm này. */
    private function reader(mixed $id): array
    {
        try {
            $id = positive_integer($id, 'id');
        } catch (ApiException $exception) {
            throw new ApiException(422, 'Yêu cầu không hợp lệ.', ['id' => 'ID bạn đọc không hợp lệ.']);
        }

        $row = loan_reader($this->db, $id);
        if ($row === null) {
            throw new ApiException(404, 'Không tìm thấy bạn đọc.');
        }
        if ($row['status'] !== 1) {
            $message = 'Tài khoản bạn đọc không hoạt động.';
            throw new ApiException(422, $message, ['user_id' => $message]);
        }

        $today = loan_today();
        return ['borrowed_date' => $today, 'reader' => self::readerData(loan_reader_summary($this->db, $row, $today))];
    }

    /** Bước xác nhận: chỉ đọc, không mở giao dịch, không khóa. */
    public function confirm(array $input): array
    {
        $check = loan_check_borrow(
            $this->db,
            $input['user_id'],
            $input['book_id'],
            $input['return_plan_date'],
            false
        );
        if (!$check['allowed']) {
            throw self::rejected($check['violations']);
        }
        return self::loanData($check, $input);
    }

    /**
     * Lưu phiếu trong một giao dịch: khóa bạn đọc, khóa sách, kiểm tra lại, INSERT, commit.
     * Kết quả của bước xác nhận không được dùng lại.
     */
    public function save(array $input, int $adminId): array
    {
        // Chỉ áp dụng cho kết nối của request này.
        $this->db->exec('SET SESSION innodb_lock_wait_timeout = ' . self::LOCK_WAIT_SECONDS);
        try {
            loan_begin($this->db);
            $check = loan_check_borrow(
                $this->db,
                $input['user_id'],
                $input['book_id'],
                $input['return_plan_date'],
                true
            );
            if (!$check['allowed']) {
                throw self::rejected($check['violations']);
            }
            $id = $this->model->insert($input + [
                'borrowed_date' => $check['borrowed_date'],
                'lend_admin_id' => $adminId,
            ]);
            $this->db->commit();
        } catch (Throwable $exception) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            // 1205: hết thời gian chờ khóa; 1213: deadlock.
            if ($exception instanceof PDOException && in_array($exception->errorInfo[1] ?? null, [1205, 1213], true)) {
                error_log((string) $exception);
                throw new ApiException(409, 'Dữ liệu đang được xử lý ở nơi khác. Vui lòng thử lại.');
            }
            throw $exception;
        }

        // Số liệu sau khi phiếu mới đã được lưu.
        $check['reader']['open_count']++;
        $check['book']['open_count']++;
        $check['book']['available']--;
        return ['id' => $id] + self::loanData($check, $input);
    }

    private static function readerData(array $reader): array
    {
        return [
            'id' => $reader['id'],
            'user_code' => $reader['user_code'],
            'name' => $reader['name'],
            'type' => $reader['type'],
            'type_label' => $reader['type_label'],
            'open_count' => $reader['open_count'],
            'overdue_count' => $reader['overdue_count'],
            'max_books' => $reader['rule']['max_books'] ?? null,
            'loan_days' => $reader['rule']['loan_days'] ?? null,
            'default_due_date' => $reader['default_due_date'],
        ];
    }

    private static function loanData(array $check, array $input): array
    {
        return [
            'reader' => self::readerData($check['reader']),
            'book' => $check['book'],
            'borrowed_date' => $check['borrowed_date'],
            'return_plan_date' => $input['return_plan_date'],
            'description' => $input['description'],
        ];
    }

    /** Gộp các lý do từ chối theo trường để giao diện hiển thị tại chỗ. */
    private static function rejected(array $violations): ApiException
    {
        $errors = [];
        foreach ($violations as ['field' => $field, 'message' => $message]) {
            $errors[$field] = isset($errors[$field]) ? $errors[$field] . ' ' . $message : $message;
        }
        return new ApiException(422, 'Không thể lập phiếu mượn.', $errors);
    }
}
