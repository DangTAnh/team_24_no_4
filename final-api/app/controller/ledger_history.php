<?php
declare(strict_types=1);

require_once __DIR__ . '/../common/api.php';
require_once __DIR__ . '/../common/db.php';
require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../model/ledger_history.php';

class LedgerHistoryController
{
    private LedgerHistoryModel $model;

    public function __construct(LedgerHistoryModel $model)
    {
        $this->model = $model;
    }

    public static function run(): void
    {
        start_auth_session();
        require_admin();
        require_method(['GET']);
        (new self(new LedgerHistoryModel(db())))->index($_GET);
    }

    public static function validate(array $query, string $today): array
    {
        $mode = $query['mode'] ?? 'book';
        if (!is_string($mode) || !in_array($mode, ['book', 'reader'], true)) {
            throw new ApiException(422, 'Invalid mode.', ['mode' => 'Use book or reader.']);
        }
        $values = ['mode' => $mode, 'today' => $today];
        foreach (['book', 'reader'] as $field) {
            try {
                $values[$field] = search_keyword(['q' => $query[$field] ?? '']);
            } catch (ApiException $exception) {
                throw new ApiException(422, 'Invalid keyword.', [$field => $exception->errors['q']]);
            }
        }
        $date = new DateTimeImmutable($today);
        // Match MySQL DATE_SUB for a leap-day default.
        $year = (int) $date->format('Y') - 1;
        $month = (int) $date->format('m');
        $day = (int) $date->format('d');
        $targetMonth = new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month));
        $start = $targetMonth->setDate($year, $month, min($day, (int) $targetMonth->format('t')))->format('Y-m-d');
        foreach (['from' => $start, 'to' => $today] as $field => $default) {
            $value = $query[$field] ?? $default;
            $parsed = is_string($value) ? DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
            if (!is_string($value) || !preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/D', $value)
                || $parsed === false || $parsed->format('Y-m-d') !== $value
                || $value < '1000-01-01') {
                throw new ApiException(422, 'Invalid date.', [$field => 'Use a valid YYYY-MM-DD date.']);
            }
            $values[$field] = $value;
        }
        if ($values['from'] > $values['to']) {
            throw new ApiException(422, 'Invalid date range.', ['from' => 'Must be on or before to.']);
        }
        if (array_key_exists('book_id', $query) && array_key_exists('user_id', $query)) {
            throw new ApiException(422, 'Choose only one detail selector.', ['id' => 'Use book_id or user_id.']);
        }
        foreach (['book_id', 'user_id'] as $field) {
            if (array_key_exists($field, $query)) {
                $values[$field] = positive_integer($query[$field], $field);
            }
        }
        return $values;
    }

    public function index(array $query): void
    {
        $values = self::validate($query, date('Y-m-d'));
        if (isset($values['book_id'])) {
            $data = $this->model->details($values, 'book', $values['book_id']);
        } elseif (isset($values['user_id'])) {
            $data = $this->model->details($values, 'reader', $values['user_id']);
        } else {
            $data = $this->model->summary($values);
        }
        json_response(true, 'Loan history loaded.', $data);
    }
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    LedgerHistoryController::run();
}
