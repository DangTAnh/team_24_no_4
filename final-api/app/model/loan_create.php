<?php
declare(strict_types=1);

/** Truy vấn của màn hình Mượn sách (No11). Điều kiện mượn nằm ở helpers/loan_rule.php. */
class LoanCreateModel
{
    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    /** Bạn đọc đang hoạt động, tìm theo mã, tên hoặc email. */
    public function searchReaders(string $keyword, int $limit): array
    {
        $from = ' FROM users WHERE status = 1'
            . " AND (user_code LIKE ? ESCAPE '!' OR name LIKE ? ESCAPE '!' OR email LIKE ? ESCAPE '!')";
        $params = array_fill(0, 3, $this->like($keyword));
        $rows = $this->rows(
            'SELECT id, type, user_code, name' . $from . ' ORDER BY name, id LIMIT ' . $limit,
            $params
        );
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['type'] = (int) $row['type'];
        }
        unset($row);
        return ['rows' => $rows, 'total' => $this->count($from, $params)];
    }

    /** Sách còn ít nhất một cuốn (mọi phiếu chưa trả đều bị trừ), tìm theo tên, ISBN hoặc tác giả. */
    public function searchBooks(string $keyword, int $limit): array
    {
        $from = ' FROM books AS b LEFT JOIN ('
            . ' SELECT book_id, COUNT(*) AS open_count FROM book_transactions'
            . ' WHERE return_actual_date IS NULL GROUP BY book_id'
            . ' ) AS o ON o.book_id = b.id'
            . ' WHERE b.quantity > COALESCE(o.open_count, 0)'
            . " AND (b.name LIKE ? ESCAPE '!' OR b.isbn LIKE ? ESCAPE '!' OR b.author LIKE ? ESCAPE '!')";
        $params = array_fill(0, 3, $this->like($keyword));
        $rows = $this->rows(
            'SELECT b.id, b.name, b.author, b.isbn, b.shelf, b.quantity, COALESCE(o.open_count, 0) AS open_count'
            . $from . ' ORDER BY b.name, b.id LIMIT ' . $limit,
            $params
        );
        foreach ($rows as &$row) {
            foreach (['id', 'quantity', 'open_count'] as $field) {
                $row[$field] = (int) $row[$field];
            }
            $row['available'] = $row['quantity'] - $row['open_count'];
        }
        unset($row);
        return ['rows' => $rows, 'total' => $this->count($from, $params)];
    }

    /** Ghi phiếu mới; created và updated dùng giá trị mặc định của bảng. */
    public function insert(array $loan): int
    {
        $this->db->prepare(
            'INSERT INTO book_transactions (book_id, user_id, borrowed_date, return_plan_date,'
            . ' return_actual_date, renew_count, lend_admin_id, return_admin_id, description)'
            . ' VALUES (?, ?, ?, ?, NULL, 0, ?, NULL, ?)'
        )->execute([
            $loan['book_id'],
            $loan['user_id'],
            $loan['borrowed_date'],
            $loan['return_plan_date'],
            $loan['lend_admin_id'],
            $loan['description'],
        ]);
        return (int) $this->db->lastInsertId();
    }

    private function like(string $keyword): string
    {
        return '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $keyword) . '%';
    }

    private function rows(string $sql, array $params): array
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    private function count(string $from, array $params): int
    {
        $statement = $this->db->prepare('SELECT COUNT(*)' . $from);
        $statement->execute($params);
        return (int) $statement->fetchColumn();
    }
}
