<?php
declare(strict_types=1);

require_once __DIR__ . '/../common/db.php';

function escape_category_like(string $value): string
{
    return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value);
}

function count_categories(string $query): int
{
    $whereSql = '';
    $params = [];
    if ($query !== '') {
        $whereSql = "WHERE c.code LIKE :q_code ESCAPE '!' OR c.name LIKE :q_name ESCAPE '!'";
        $like = '%' . escape_category_like($query) . '%';
        $params[':q_code'] = $like;
        $params[':q_name'] = $like;
    }

    $stmt = db()->prepare("SELECT COUNT(*) FROM categories c {$whereSql}");
    foreach ($params as $key => $val) {
        $stmt->bindValue($key, $val, PDO::PARAM_STR);
    }
    $stmt->execute();
    return (int) $stmt->fetchColumn();
}

function list_categories(string $query, int $limit, int $offset): array
{
    $whereSql = '';
    $params = [];
    if ($query !== '') {
        $whereSql = "WHERE c.code LIKE :q_code ESCAPE '!' OR c.name LIKE :q_name ESCAPE '!'";
        $like = '%' . escape_category_like($query) . '%';
        $params[':q_code'] = $like;
        $params[':q_name'] = $like;
    }

    $sql = "SELECT c.id, c.code, c.name, c.sort_order, COUNT(b.id) AS book_count, c.created, c.updated
            FROM categories c
            LEFT JOIN books b ON b.category_id = c.id
            {$whereSql}
            GROUP BY c.id, c.code, c.name, c.sort_order, c.created, c.updated
            ORDER BY c.id DESC
            LIMIT :limit OFFSET :offset";

    $stmt = db()->prepare($sql);
    foreach ($params as $key => $val) {
        $stmt->bindValue($key, $val, PDO::PARAM_STR);
    }
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    return $stmt->fetchAll();
}

function find_category_by_id(int $id): ?array
{
    $stmt = db()->prepare(
        'SELECT id, code, name, sort_order, created, updated FROM categories WHERE id = :id'
    );
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch();
    return $row !== false ? $row : null;
}

function category_code_exists(string $code): bool
{
    $stmt = db()->prepare('SELECT id FROM categories WHERE LOWER(code) = LOWER(:code) LIMIT 1');
    $stmt->execute([':code' => $code]);
    return $stmt->fetch() !== false;
}

function category_name_exists(string $name): bool
{
    $stmt = db()->prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(:name) LIMIT 1');
    $stmt->execute([':name' => $name]);
    return $stmt->fetch() !== false;
}

function create_category(string $code, string $name, int $sortOrder): array
{
    $stmt = db()->prepare(
        'INSERT INTO categories (code, name, sort_order) VALUES (:code, :name, :sort_order)'
    );
    $stmt->execute([
        ':code' => $code,
        ':name' => $name,
        ':sort_order' => $sortOrder,
    ]);

    $newId = (int) db()->lastInsertId();
    return find_category_by_id($newId) ?? [
        'id' => $newId,
        'code' => $code,
        'name' => $name,
        'sort_order' => $sortOrder,
    ];
}

function count_books_in_category(int $categoryId): int
{
    $stmt = db()->prepare('SELECT COUNT(*) FROM books WHERE category_id = :category_id');
    $stmt->execute([':category_id' => $categoryId]);
    return (int) $stmt->fetchColumn();
}

function delete_category(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM categories WHERE id = :id');
    $stmt->execute([':id' => $id]);
    return $stmt->rowCount() > 0;
}
