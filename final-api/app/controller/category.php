<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../model/category.php';

function validate_category_input(array $input, ?int $excludeId = null): array
{
    $errors = [];

    $rawCode = array_key_exists('code', $input) ? $input['code'] : '';
    $code = '';
    if (!is_string($rawCode)) {
        $errors['code'] = 'Mã thể loại phải là chuỗi ký tự.';
    } else {
        $code = trim($rawCode);
        if ($code === '') {
            $errors['code'] = 'Hãy nhập mã thể loại.';
        } elseif (!mb_check_encoding($code, 'UTF-8')) {
            $errors['code'] = 'Mã thể loại không hợp lệ.';
        } elseif (mb_strlen($code, 'UTF-8') > 10) {
            $errors['code'] = 'Không nhập quá 10 ký tự.';
        } elseif (!preg_match('/^[A-Z0-9]+$/', $code)) {
            $errors['code'] = 'Mã chỉ gồm chữ in hoa và số.';
        }
    }

    $rawName = array_key_exists('name', $input) ? $input['name'] : '';
    $name = '';
    if (!is_string($rawName)) {
        $errors['name'] = 'Tên thể loại phải là chuỗi ký tự.';
    } else {
        $trimmedName = trim($rawName);
        if ($trimmedName === '') {
            $errors['name'] = 'Hãy nhập tên thể loại.';
        } elseif (!mb_check_encoding($trimmedName, 'UTF-8')) {
            $errors['name'] = 'Tên thể loại không hợp lệ.';
        } else {
            $name = preg_replace('/\s+/u', ' ', $trimmedName) ?? $trimmedName;
            if (mb_strlen($name, 'UTF-8') > 50) {
                $errors['name'] = 'Không nhập quá 50 ký tự.';
            }
        }
    }

    $rawSortOrder = array_key_exists('sort_order', $input) ? $input['sort_order'] : '';
    $sortOrder = null;
    if (!is_string($rawSortOrder) && !is_int($rawSortOrder)) {
        $errors['sort_order'] = 'Thứ tự phải là số nguyên từ 0 đến 999.';
    } else {
        $sortStr = is_int($rawSortOrder) ? (string) $rawSortOrder : trim($rawSortOrder);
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
    }

    if (!isset($errors['code']) && category_code_exists($code, $excludeId)) {
        $errors['code'] = 'Mã thể loại đã tồn tại.';
    }

    if (!isset($errors['name']) && category_name_exists($name, $excludeId)) {
        $errors['name'] = 'Tên thể loại đã tồn tại.';
    }

    if ($errors !== []) {
        throw new ApiException(422, 'Dữ liệu thể loại chưa hợp lệ.', $errors);
    }

    return [
        'code' => $code,
        'name' => $name,
        'sort_order' => $sortOrder,
    ];
}

function category_list_controller(array $query): array
{
    $keyword = search_keyword($query);
    $page = positive_integer($query['page'] ?? 1, 'page');
    $rawLimit = $query['limit'] ?? 10;
    $limit = positive_integer($rawLimit, 'limit');
    if (!in_array($limit, [10, 20], true)) {
        $limit = 10;
    }

    $total = count_categories($keyword);
    $totalPages = $total > 0 ? (int) ceil($total / $limit) : 1;
    if ($page > $totalPages) {
        $page = $totalPages;
    }
    $offset = ($page - 1) * $limit;

    return [
        'items' => list_categories($keyword, $limit, $offset),
        'total' => $total,
        'page' => $page,
        'limit' => $limit,
        'total_pages' => $totalPages,
        'query' => $keyword,
    ];
}

function category_detail_controller(mixed $rawId): array
{
    $id = positive_integer($rawId, 'id');
    $category = find_category_by_id($id);
    if ($category === null) {
        throw new ApiException(404, 'Không tìm thấy thể loại.');
    }
    return $category;
}

function category_options_controller(): array
{
    return ['items' => list_all_categories()];
}

function category_create_controller(array $input, bool $validateOnly): array
{
    $validated = validate_category_input($input);
    if ($validateOnly) {
        return $validated;
    }

    try {
        return create_category($validated['code'], $validated['name'], $validated['sort_order']);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            $errors = [];
            if (category_code_exists($validated['code'])) {
                $errors['code'] = 'Mã thể loại đã tồn tại.';
            }
            if (category_name_exists($validated['name'])) {
                $errors['name'] = 'Tên thể loại đã tồn tại.';
            }
            if ($errors === []) {
                $errors['code'] = 'Mã hoặc tên thể loại đã tồn tại.';
            }
            throw new ApiException(422, 'Dữ liệu thể loại chưa hợp lệ.', $errors);
        }
        throw $e;
    }
}

function category_update_controller(mixed $rawId, array $input, bool $validateOnly): array
{
    $id = positive_integer($rawId, 'id');
    $existing = find_category_by_id($id);
    if ($existing === null) {
        throw new ApiException(404, 'Không tìm thấy thể loại.');
    }

    $validated = validate_category_input($input, $id);
    if ($validateOnly) {
        return ['id' => $id] + $validated;
    }

    try {
        $updated = update_category($id, $validated['code'], $validated['name'], $validated['sort_order']);
        if ($updated === null) {
            throw new ApiException(404, 'Không tìm thấy thể loại.');
        }
        return $updated;
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            $errors = [];
            if (category_code_exists($validated['code'], $id)) {
                $errors['code'] = 'Mã thể loại đã tồn tại.';
            }
            if (category_name_exists($validated['name'], $id)) {
                $errors['name'] = 'Tên thể loại đã tồn tại.';
            }
            if ($errors === []) {
                $errors['code'] = 'Mã hoặc tên thể loại đã tồn tại.';
            }
            throw new ApiException(422, 'Dữ liệu thể loại chưa hợp lệ.', $errors);
        }
        throw $e;
    }
}

function category_delete_controller(mixed $rawId): array
{
    $id = positive_integer($rawId, 'id');
    $category = find_category_by_id($id);
    if ($category === null) {
        throw new ApiException(404, 'Không tìm thấy thể loại.');
    }

    $bookCount = count_books_in_category($id);
    if ($bookCount > 0) {
        throw new ApiException(
            409,
            'Thể loại đang có sách, không thể xóa.',
            ['id' => 'Thể loại đang có sách, không thể xóa.']
        );
    }

    try {
        if (!delete_category($id)) {
            throw new ApiException(404, 'Không tìm thấy thể loại.');
        }
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            throw new ApiException(
                409,
                'Thể loại đang có sách, không thể xóa.',
                ['id' => 'Thể loại đang có sách, không thể xóa.']
            );
        }
        throw $e;
    }

    return $category;
}
