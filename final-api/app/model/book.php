<?php
declare(strict_types=1);

require_once __DIR__ . '/../common/db.php';

function escape_book_like(string $value): string
{
    return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value);
}

function normalize_book_row(array $row): array
{
    $quantity = (int) $row['quantity'];
    $borrowedCount = (int) ($row['borrowed_count'] ?? 0);
    $availableCount = max(0, $quantity - $borrowedCount);
    $cover = isset($row['cover']) && $row['cover'] !== '' ? (string) $row['cover'] : null;

    return [
        'id' => (int) $row['id'],
        'category_id' => (int) $row['category_id'],
        'category_code' => (string) ($row['category_code'] ?? ''),
        'category_name' => (string) ($row['category_name'] ?? ''),
        'isbn' => isset($row['isbn']) && $row['isbn'] !== '' ? (string) $row['isbn'] : null,
        'name' => (string) $row['name'],
        'author' => (string) $row['author'],
        'publisher' => isset($row['publisher']) && $row['publisher'] !== '' ? (string) $row['publisher'] : null,
        'publish_year' => $row['publish_year'] !== null && $row['publish_year'] !== '' ? (int) $row['publish_year'] : null,
        'shelf' => isset($row['shelf']) && $row['shelf'] !== '' ? (string) $row['shelf'] : null,
        'quantity' => $quantity,
        'borrowed_count' => $borrowedCount,
        'available_count' => $availableCount,
        'status' => $availableCount > 0 ? 'available' : 'out_of_stock',
        'cover' => $cover,
        'cover_url' => $cover !== null ? '/web/cover/' . rawurlencode($cover) : null,
        'description' => isset($row['description']) && $row['description'] !== '' ? (string) $row['description'] : null,
        'created' => $row['created'] ?? null,
        'updated' => $row['updated'] ?? null,
    ];
}

function book_base_from_sql(): string
{
    // Thống nhất với No11 (PR #10): mọi phiếu có return_actual_date IS NULL
    // (bao gồm cả phiếu quá hạn chưa trả) đều được tính vào số đang mượn.
    return 'FROM books b
            INNER JOIN categories c ON c.id = b.category_id
            LEFT JOIN (
                SELECT book_id, COUNT(*) AS borrowed_count
                FROM book_transactions
                WHERE return_actual_date IS NULL
                GROUP BY book_id
            ) bt ON bt.book_id = b.id';
}

function build_book_filter_sql(array $filters): array
{
    $conditions = [];
    $params = [];

    if (($filters['category_id'] ?? null) !== null) {
        $conditions[] = 'b.category_id = :category_id';
        $params[':category_id'] = [(int) $filters['category_id'], PDO::PARAM_INT];
    }

    $query = (string) ($filters['q'] ?? '');
    if ($query !== '') {
        $like = '%' . escape_book_like($query) . '%';
        $params[':q_name'] = [$like, PDO::PARAM_STR];
        $params[':q_author'] = [$like, PDO::PARAM_STR];
        $params[':q_isbn'] = [$like, PDO::PARAM_STR];
        $params[':q_publisher'] = [$like, PDO::PARAM_STR];

        $isbnNormalized = str_replace('-', '', $query);
        if ($isbnNormalized !== '' && $isbnNormalized !== $query) {
            $params[':q_isbn_norm'] = ['%' . escape_book_like($isbnNormalized) . '%', PDO::PARAM_STR];
            $conditions[] = "(b.name LIKE :q_name ESCAPE '!' OR b.author LIKE :q_author ESCAPE '!' OR b.isbn LIKE :q_isbn ESCAPE '!' OR b.isbn LIKE :q_isbn_norm ESCAPE '!' OR b.publisher LIKE :q_publisher ESCAPE '!')";
        } else {
            $conditions[] = "(b.name LIKE :q_name ESCAPE '!' OR b.author LIKE :q_author ESCAPE '!' OR b.isbn LIKE :q_isbn ESCAPE '!' OR b.publisher LIKE :q_publisher ESCAPE '!')";
        }
    }

    $status = (string) ($filters['status'] ?? 'all');
    if ($status === 'available') {
        $conditions[] = 'b.quantity > COALESCE(bt.borrowed_count, 0)';
    } elseif ($status === 'out_of_stock') {
        $conditions[] = 'b.quantity <= COALESCE(bt.borrowed_count, 0)';
    }

    $whereSql = $conditions !== [] ? 'WHERE ' . implode(' AND ', $conditions) : '';
    return [$whereSql, $params];
}

function bind_book_params(PDOStatement $stmt, array $params): void
{
    foreach ($params as $key => [$val, $type]) {
        $stmt->bindValue($key, $val, $type);
    }
}

function count_books(array $filters): int
{
    [$whereSql, $params] = build_book_filter_sql($filters);
    $sql = 'SELECT COUNT(*) ' . book_base_from_sql() . ' ' . $whereSql;

    $stmt = db()->prepare($sql);
    bind_book_params($stmt, $params);
    $stmt->execute();
    return (int) $stmt->fetchColumn();
}

function list_books(array $filters, int $limit, int $offset): array
{
    [$whereSql, $params] = build_book_filter_sql($filters);
    $sql = 'SELECT b.id, b.category_id, c.code AS category_code, c.name AS category_name,
                   b.isbn, b.name, b.author, b.publisher, b.publish_year, b.shelf,
                   b.quantity, COALESCE(bt.borrowed_count, 0) AS borrowed_count,
                   GREATEST(0, b.quantity - COALESCE(bt.borrowed_count, 0)) AS available_count,
                   b.cover, b.description, b.created, b.updated
            ' . book_base_from_sql() . '
            ' . $whereSql . '
            ORDER BY b.id DESC
            LIMIT :limit OFFSET :offset';

    $stmt = db()->prepare($sql);
    bind_book_params($stmt, $params);
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    return array_map('normalize_book_row', $stmt->fetchAll());
}

function find_book_by_id(int $id): ?array
{
    $sql = 'SELECT b.id, b.category_id, c.code AS category_code, c.name AS category_name,
                   b.isbn, b.name, b.author, b.publisher, b.publish_year, b.shelf,
                   b.quantity, COALESCE(bt.borrowed_count, 0) AS borrowed_count,
                   GREATEST(0, b.quantity - COALESCE(bt.borrowed_count, 0)) AS available_count,
                   b.cover, b.description, b.created, b.updated
            ' . book_base_from_sql() . '
            WHERE b.id = :id';

    $stmt = db()->prepare($sql);
    $stmt->bindValue(':id', $id, PDO::PARAM_INT);
    $stmt->execute();
    $row = $stmt->fetch();
    return $row !== false ? normalize_book_row($row) : null;
}

function book_isbn_exists(string $isbn, ?int $excludeId = null): bool
{
    $sql = 'SELECT id FROM books WHERE isbn = :isbn';
    $params = [':isbn' => $isbn];
    if ($excludeId !== null) {
        $sql .= ' AND id <> :exclude_id';
        $params[':exclude_id'] = $excludeId;
    }
    $sql .= ' LIMIT 1';

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetch() !== false;
}

function book_cover_exists(string $cover, ?int $excludeId = null): bool
{
    $sql = 'SELECT id FROM books WHERE cover = :cover';
    $params = [':cover' => $cover];
    if ($excludeId !== null) {
        $sql .= ' AND id <> :exclude_id';
        $params[':exclude_id'] = $excludeId;
    }
    $sql .= ' LIMIT 1';

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetch() !== false;
}

function create_book(array $data): array
{
    $stmt = db()->prepare(
        'INSERT INTO books (category_id, isbn, name, author, publisher, publish_year, shelf, quantity, cover, description)
         VALUES (:category_id, :isbn, :name, :author, :publisher, :publish_year, :shelf, :quantity, :cover, :description)'
    );
    $stmt->bindValue(':category_id', $data['category_id'], PDO::PARAM_INT);
    $stmt->bindValue(':isbn', $data['isbn'], $data['isbn'] === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->bindValue(':name', $data['name'], PDO::PARAM_STR);
    $stmt->bindValue(':author', $data['author'], PDO::PARAM_STR);
    $stmt->bindValue(':publisher', $data['publisher'], $data['publisher'] === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->bindValue(':publish_year', $data['publish_year'], $data['publish_year'] === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':shelf', $data['shelf'], $data['shelf'] === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->bindValue(':quantity', $data['quantity'], PDO::PARAM_INT);
    $stmt->bindValue(':cover', $data['cover'], $data['cover'] === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->bindValue(':description', $data['description'], $data['description'] === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->execute();

    $newId = (int) db()->lastInsertId();
    return find_book_by_id($newId) ?? [
        'id' => $newId,
        'category_id' => $data['category_id'],
        'category_code' => $data['category_code'] ?? '',
        'category_name' => $data['category_name'] ?? '',
        'isbn' => $data['isbn'],
        'name' => $data['name'],
        'author' => $data['author'],
        'publisher' => $data['publisher'],
        'publish_year' => $data['publish_year'],
        'shelf' => $data['shelf'],
        'quantity' => $data['quantity'],
        'borrowed_count' => 0,
        'available_count' => $data['quantity'],
        'status' => 'available',
        'cover' => $data['cover'],
        'cover_url' => $data['cover'] !== null ? '/web/cover/' . rawurlencode($data['cover']) : null,
        'description' => $data['description'],
    ];
}
