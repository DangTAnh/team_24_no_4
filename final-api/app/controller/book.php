<?php
declare(strict_types=1);

require_once __DIR__ . '/common.php';
require_once __DIR__ . '/../model/book.php';

function parse_book_status_filter(array $query): string
{
    $raw = $query['status'] ?? '';
    $tokens = [];

    if (is_array($raw)) {
        foreach ($raw as $item) {
            if (!is_string($item)) {
                throw new ApiException(422, 'Bộ lọc tình trạng không hợp lệ.', [
                    'status' => 'Tình trạng chỉ nhận available hoặc out_of_stock.',
                ]);
            }
            $trimmed = trim($item);
            if ($trimmed !== '') {
                $tokens[] = $trimmed;
            }
        }
    } elseif (is_string($raw)) {
        foreach (explode(',', $raw) as $part) {
            $trimmed = trim($part);
            if ($trimmed !== '') {
                $tokens[] = $trimmed;
            }
        }
    } else {
        throw new ApiException(422, 'Bộ lọc tình trạng không hợp lệ.', [
            'status' => 'Tình trạng chỉ nhận available hoặc out_of_stock.',
        ]);
    }

    $tokens = array_values(array_unique($tokens));
    foreach ($tokens as $token) {
        if (!in_array($token, ['all', 'available', 'out_of_stock'], true)) {
            throw new ApiException(422, 'Bộ lọc tình trạng không hợp lệ.', [
                'status' => 'Tình trạng chỉ nhận available hoặc out_of_stock.',
            ]);
        }
    }

    if ($tokens === [] || in_array('all', $tokens, true) || count($tokens) >= 2) {
        return 'all';
    }

    return $tokens[0];
}

function book_list_controller(array $query): array
{
    $categoryId = null;
    if (array_key_exists('category_id', $query) && $query['category_id'] !== '' && $query['category_id'] !== null) {
        $categoryId = positive_integer($query['category_id'], 'category_id');
    }

    $keyword = search_keyword($query);
    $status = parse_book_status_filter($query);
    $page = positive_integer($query['page'] ?? 1, 'page');
    $rawLimit = $query['limit'] ?? 10;
    $limit = positive_integer($rawLimit, 'limit');
    if (!in_array($limit, [10, 20], true)) {
        $limit = 10;
    }

    $filters = [
        'category_id' => $categoryId,
        'q' => $keyword,
        'status' => $status,
    ];

    $total = count_books($filters);
    $totalPages = $total > 0 ? (int) ceil($total / $limit) : 1;
    if ($page > $totalPages) {
        $page = $totalPages;
    }
    $offset = ($page - 1) * $limit;

    return [
        'items' => list_books($filters, $limit, $offset),
        'total' => $total,
        'page' => $page,
        'limit' => $limit,
        'total_pages' => $totalPages,
        'filters' => $filters,
    ];
}
