<?php
declare(strict_types=1);

class LedgerHistoryModel
{
    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    private function conditions(array $filters, array &$params): string
    {
        $params = ['date_from' => $filters['from'], 'date_to' => $filters['to']];
        $where = ' WHERE t.borrowed_date BETWEEN :date_from AND :date_to';
        foreach (['book' => ['b.name', 'b.isbn'], 'reader' => ['u.user_code', 'u.name']] as $key => $columns) {
            if ($filters[$key] === '') {
                continue;
            }
            $pattern = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $filters[$key]) . '%';
            $where .= " AND ({$columns[0]} LIKE :{$key}_first ESCAPE '!'"
                . " OR {$columns[1]} LIKE :{$key}_second ESCAPE '!')";
            $params[$key . '_first'] = $pattern;
            $params[$key . '_second'] = $pattern;
        }
        return $where;
    }

    private function joins(): string
    {
        return ' FROM book_transactions AS t'
            . ' JOIN books AS b ON b.id = t.book_id'
            . ' JOIN users AS u ON u.id = t.user_id'
            . ' LEFT JOIN categories AS c ON c.id = b.category_id';
    }

    public function summary(array $filters): array
    {
        if (!in_array($filters['mode'], ['book', 'reader'], true)) {
            throw new InvalidArgumentException('Invalid summary mode.');
        }
        $params = [];
        $where = $this->conditions($filters, $params);
        $params['today'] = $filters['today'];
        $byBook = $filters['mode'] === 'book';
        $fields = $byBook
            ? 'b.id AS book_id, b.name AS book_name, c.name AS category_name'
            : 'u.id AS user_id, u.user_code, u.name AS reader_name, u.type AS reader_type';
        $group = $byBook ? 'b.id, b.name, c.name' : 'u.id, u.user_code, u.name, u.type';
        $id = $byBook ? 'b.id' : 'u.id';
        $sql = 'SELECT ' . $fields . ', COUNT(*) AS loan_count,'
            . ' SUM(CASE WHEN t.return_actual_date IS NULL AND t.return_plan_date >= :today'
            . ' THEN 1 ELSE 0 END) AS borrowing_count,'
            . ' SUM(CASE WHEN t.return_actual_date > t.return_plan_date THEN 1 ELSE 0 END) AS late_return_count,'
            . ' MAX(t.borrowed_date) AS latest_borrowed_date'
            . $this->joins() . $where . ' GROUP BY ' . $group
            . ' ORDER BY loan_count DESC, ' . $id . ' ASC';
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        $items = $statement->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$row) {
            foreach ([$byBook ? 'book_id' : 'user_id', 'loan_count', 'borrowing_count', 'late_return_count'] as $field) {
                $row[$field] = (int) $row[$field];
            }
            if (!$byBook && $row['reader_type'] !== null) {
                $row['reader_type'] = (int) $row['reader_type'];
            }
        }
        unset($row);
        return ['items' => $items, 'total' => count($items)];
    }

    public function details(array $filters, string $kind, int $id): array
    {
        if (!in_array($kind, ['book', 'reader'], true) || $id < 1) {
            throw new InvalidArgumentException('Invalid detail selector.');
        }
        $params = [];
        $where = $this->conditions($filters, $params);
        $where .= $kind === 'book' ? ' AND t.book_id = :selected_id' : ' AND t.user_id = :selected_id';
        $params['selected_id'] = $id;
        $params['late_today'] = $filters['today'];
        $params['today'] = $filters['today'];
        $sql = 'SELECT t.id, b.id AS book_id, b.name AS book_name, b.isbn, c.name AS category_name,'
            . ' u.id AS user_id, u.user_code, u.name AS reader_name, u.type AS reader_type,'
            . ' t.borrowed_date, t.return_plan_date, t.return_actual_date, t.renew_count,'
            . ' GREATEST(DATEDIFF(COALESCE(t.return_actual_date, :late_today), t.return_plan_date), 0) AS late_days,'
            . " CASE WHEN t.return_actual_date > t.return_plan_date THEN 'returned_late'"
            . " WHEN t.return_actual_date IS NOT NULL THEN 'returned'"
            . " WHEN t.return_plan_date < :today THEN 'overdue' ELSE 'borrowing' END AS status"
            . $this->joins() . $where . ' ORDER BY t.borrowed_date DESC, t.id DESC';
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        $items = $statement->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as &$row) {
            foreach (['id', 'book_id', 'user_id', 'renew_count', 'late_days'] as $field) {
                $row[$field] = (int) $row[$field];
            }
            if ($row['reader_type'] !== null) {
                $row['reader_type'] = (int) $row['reader_type'];
            }
        }
        unset($row);
        return ['items' => $items, 'total' => count($items)];
    }
}
