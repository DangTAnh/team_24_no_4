<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/auth.php';

send_cors_headers();
require_admin();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $pdo = get_pdo();
} catch (Throwable $e) {
    json_response([
        'success' => false,
        'message' => 'Không thể kết nối cơ sở dữ liệu.',
    ], 500);
}

if ($method === 'GET') {
    handle_list_categories($pdo);
}

if ($method === 'POST') {
    handle_create_category($pdo);
}

json_response([
    'success' => false,
    'message' => 'Phương thức không được hỗ trợ.',
], 405);

function escape_like(string $value): string
{
    return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value);
}

function handle_list_categories(PDO $pdo): never
{
    $query = trim((string) ($_GET['q'] ?? ''));
    $page = max(1, (int) ($_GET['page'] ?? 1));
    $limit = (int) ($_GET['limit'] ?? 10);
    if (!in_array($limit, [10, 20], true)) {
        $limit = 10;
    }

    $whereSql = '';
    $params = [];
    if ($query !== '') {
        $whereSql = "WHERE c.code LIKE :q_code ESCAPE '!' OR c.name LIKE :q_name ESCAPE '!'";
        $like = '%' . escape_like($query) . '%';
        $params[':q_code'] = $like;
        $params[':q_name'] = $like;
    }

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM categories c {$whereSql}");
    foreach ($params as $key => $val) {
        $countStmt->bindValue($key, $val, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $total = (int) $countStmt->fetchColumn();

    $totalPages = $total > 0 ? (int) ceil($total / $limit) : 1;
    if ($page > $totalPages) {
        $page = $totalPages;
    }
    $offset = ($page - 1) * $limit;

    $listSql = "SELECT c.id, c.code, c.name, c.sort_order, COUNT(b.id) AS book_count, c.created, c.updated
                FROM categories c
                LEFT JOIN books b ON b.category_id = c.id
                {$whereSql}
                GROUP BY c.id, c.code, c.name, c.sort_order, c.created, c.updated
                ORDER BY c.id DESC
                LIMIT :limit OFFSET :offset";
    $listStmt = $pdo->prepare($listSql);
    foreach ($params as $key => $val) {
        $listStmt->bindValue($key, $val, PDO::PARAM_STR);
    }
    $listStmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $listStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $listStmt->execute();

    $items = $listStmt->fetchAll();

    json_response([
        'success' => true,
        'data' => [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'total_pages' => $totalPages,
            'query' => $query,
        ],
    ]);
}

function handle_create_category(PDO $pdo): never
{
    $body = read_json_body();
    $code = trim((string) ($body['code'] ?? ''));
    $rawName = trim((string) ($body['name'] ?? ''));
    $name = preg_replace('/\s+/u', ' ', $rawName) ?? $rawName;
    $rawSortOrder = $body['sort_order'] ?? '';

    $errors = [];

    if ($code === '') {
        $errors['code'] = 'Hãy nhập mã thể loại.';
    } elseif (mb_strlen($code, 'UTF-8') > 10) {
        $errors['code'] = 'Không nhập quá 10 ký tự.';
    } elseif (!preg_match('/^[A-Z0-9]+$/', $code)) {
        $errors['code'] = 'Mã chỉ gồm chữ in hoa và số.';
    }

    if ($name === '') {
        $errors['name'] = 'Hãy nhập tên thể loại.';
    } elseif (mb_strlen($name, 'UTF-8') > 50) {
        $errors['name'] = 'Không nhập quá 50 ký tự.';
    }

    $sortOrder = null;
    $sortStr = is_string($rawSortOrder) ? trim($rawSortOrder) : (is_int($rawSortOrder) ? (string) $rawSortOrder : '');
    if ($sortStr === '') {
        $errors['sort_order'] = 'Hãy nhập thứ tự.';
    } elseif (!preg_match('/^\d+$/', $sortStr)) {
        $errors['sort_order'] = 'Thứ tự phải là số nguyên từ 0 đến 999.';
    } else {
        $sortOrder = (int) $sortStr;
        if ($sortOrder < 0 || $sortOrder > 999) {
            $errors['sort_order'] = 'Thứ tự phải là số nguyên từ 0 đến 999.';
        }
    }

    if (!isset($errors['code'])) {
        $stmt = $pdo->prepare('SELECT id FROM categories WHERE LOWER(code) = LOWER(:code) LIMIT 1');
        $stmt->execute([':code' => $code]);
        if ($stmt->fetch()) {
            $errors['code'] = 'Mã thể loại đã tồn tại.';
        }
    }

    if (!isset($errors['name'])) {
        $stmt = $pdo->prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(:name) LIMIT 1');
        $stmt->execute([':name' => $name]);
        if ($stmt->fetch()) {
            $errors['name'] = 'Tên thể loại đã tồn tại.';
        }
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => 'Dữ liệu thể loại chưa hợp lệ.',
            'errors' => $errors,
        ], 422);
    }

    $validateOnly = ($_GET['validate_only'] ?? '') === '1';
    if ($validateOnly) {
        json_response([
            'success' => true,
            'message' => 'Dữ liệu hợp lệ.',
            'data' => [
                'code' => $code,
                'name' => $name,
                'sort_order' => $sortOrder,
            ],
        ]);
    }

    try {
        $insertStmt = $pdo->prepare(
            'INSERT INTO categories (code, name, sort_order) VALUES (:code, :name, :sort_order)'
        );
        $insertStmt->execute([
            ':code' => $code,
            ':name' => $name,
            ':sort_order' => $sortOrder,
        ]);

        $newId = (int) $pdo->lastInsertId();
        $fetchStmt = $pdo->prepare(
            'SELECT id, code, name, sort_order, created, updated FROM categories WHERE id = :id'
        );
        $fetchStmt->execute([':id' => $newId]);
        $created = $fetchStmt->fetch();

        json_response([
            'success' => true,
            'message' => 'Bạn đã đăng ký thành công thể loại.',
            'data' => $created,
        ], 201);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            json_response([
                'success' => false,
                'message' => 'Mã hoặc tên thể loại đã tồn tại.',
                'errors' => [
                    'code' => 'Mã hoặc tên thể loại đã tồn tại.',
                ],
            ], 422);
        }

        json_response([
            'success' => false,
            'message' => 'Không thể lưu thể loại vào cơ sở dữ liệu.',
        ], 500);
    }
}
