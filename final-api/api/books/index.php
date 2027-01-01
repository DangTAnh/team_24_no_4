<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../../app/controller/book.php';

start_auth_session();
require_admin();

$method = require_method(['GET']);

if ($method === 'GET') {
    json_response(true, '', book_list_controller($_GET));
}
