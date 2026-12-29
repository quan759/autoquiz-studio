/* ==========================================================================
   AutoQuiz Studio — Sample Dataset: Toán Rời Rạc (Biểu diễn Đồ thị - 23 câu)
   Trích xuất đầy đủ từ tài liệu 10 trang Toán Rời Rạc (Câu 1.2 -> 1.40)
   ========================================================================== */

(function (global) {
  'use strict';

  function renderMatrix(rows) {
    let html = '<div class="table-scroll-wrap"><table class="quiz-data-table is-matrix">';
    for (let i = 0; i < rows.length; i++) {
      html += '<tr>' + rows[i].map(function (v) { return '<td>' + v + '</td>'; }).join('') + '</tr>';
    }
    html += '</table></div>';
    return html;
  }

  function renderTable(headers, rows, leftAligned) {
    let html = '<div class="table-scroll-wrap"><table class="quiz-data-table' + (leftAligned ? ' is-left-aligned' : '') + '">';
    if (headers && headers.length) {
      html += '<tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>';
    }
    for (let i = 0; i < rows.length; i++) {
      html += '<tr>' + rows[i].map(function (v) { return '<td>' + v + '</td>'; }).join('') + '</tr>';
    }
    html += '</table></div>';
    return html;
  }

  const MATRIX_1_2 = renderMatrix([
    ['0', '1', '0', '0', '0', '1'],
    ['1', '0', '1', '0', '1', '0'],
    ['0', '1', '0', '0', '1', '0'],
    ['0', '0', '0', '0', '1', '1'],
    ['0', '1', '1', '1', '0', '1'],
    ['1', '0', '0', '1', '1', '0']
  ]);

  const MATRIX_1_5 = renderMatrix([
    ['0', '1', '0', '0', '0', '2'],
    ['1', '0', '1', '0', '3', '0'],
    ['0', '1', '0', '0', '1', '0'],
    ['0', '0', '0', '0', '2', '1'],
    ['0', '3', '1', '2', '0', '1'],
    ['2', '0', '0', '1', '1', '0']
  ]);

  const TABLE_1_9 = renderTable(
    ['Đỉnh đầu', 'Đỉnh cuối', 'Đỉnh đầu', 'Đỉnh cuối'],
    [
      ['1', '4', '3', '4'],
      ['1', '5', '3', '5'],
      ['2', '4', '3', '6'],
      ['2', '6', '4', '5']
    ]
  );

  const TABLE_1_13 = renderTable(
    ['Đỉnh đầu', 'Đỉnh cuối', 'Đỉnh đầu', 'Đỉnh cuối'],
    [
      ['1', '4', '3', '4'],
      ['1', '5', '3', '5'],
      ['2', '4', '3', '5'],
      ['2', '6', '3', '6'],
      ['2', '6', '4', '5']
    ]
  );

  const TABLE_1_19 = renderTable(
    null,
    [
      ['Ke(1) = {3, 5, 6}, Ke(2) = {5}', 'Ke(5) = {1, 2, 4, 6}'],
      ['Ke(3) = {1, 6}, Ke(4) = {5}', 'Ke(6) = {1, 3, 5}']
    ],
    true
  );

  const MATRIX_1_21 = renderMatrix([
    ['0', '1', '0', '0', '0', '1'],
    ['0', '0', '1', '0', '1', '0'],
    ['1', '0', '0', '0', '1', '0'],
    ['1', '0', '0', '0', '0', '1'],
    ['0', '0', '0', '1', '0', '0'],
    ['1', '0', '0', '0', '1', '0']
  ]);

  const TABLE_1_25 = renderTable(
    ['Đỉnh đầu', 'Đỉnh cuối', 'Đỉnh đầu', 'Đỉnh cuối'],
    [
      ['1', '4', '4', '2'],
      ['1', '5', '4', '5'],
      ['2', '6', '5', '1'],
      ['3', '4', '5', '6'],
      ['3', '5', '6', '3']
    ]
  );

  const TABLE_1_29 = renderTable(
    null,
    [
      ['Ke(1) = {3, 5}, Ke(2) = {4}', 'Ke(5) = {2}'],
      ['Ke(3) = {6}, Ke(4) = {1, 5}', 'Ke(6) = {4}']
    ],
    true
  );

  const MATRIX_1_34 = renderMatrix([
    ['0', '2', '3', '∞', '∞', '6'],
    ['2', '0', '∞', '∞', '∞', '7'],
    ['3', '∞', '0', '∞', '5', '4'],
    ['∞', '∞', '∞', '0', '2', '1'],
    ['∞', '∞', '5', '2', '0', '∞'],
    ['6', '7', '4', '1', '∞', '0']
  ]);

  const TABLE_1_35 = renderTable(
    ['Đỉnh đầu', 'Đỉnh cuối', 'Trọng số', 'Đỉnh đầu', 'Đỉnh cuối', 'Trọng số'],
    [
      ['1', '5', '1', '3', '4', '7'],
      ['1', '6', '2', '3', '5', '4'],
      ['2', '3', '6', '3', '6', '5'],
      ['2', '4', '8', '5', '6', '3']
    ]
  );

  const MATRIX_1_37 = renderMatrix([
    ['0', '2', '3', '∞', '∞', '∞'],
    ['∞', '0', '5', '∞', '∞', '∞'],
    ['∞', '∞', '0', '∞', '∞', '4'],
    ['∞', '∞', '∞', '0', '2', '∞'],
    ['1', '∞', '6', '∞', '0', '∞'],
    ['∞', '7', '∞', '1', '8', '0']
  ]);

  const TABLE_1_39 = renderTable(
    ['Đỉnh đầu', 'Đỉnh cuối', 'Trọng số', 'Đỉnh đầu', 'Đỉnh cuối', 'Trọng số'],
    [
      ['1', '5', '1', '3', '6', '5'],
      ['2', '4', '1', '4', '1', '3'],
      ['3', '2', '6', '5', '3', '4'],
      ['3', '4', '7', '6', '1', '2']
    ]
  );

  function buildQ(code, intro, tableHtml, ask, opts, correctIdx, explanation) {
    return {
      id: 'sample_dm_' + code.replace('.', '_'),
      code: code,
      stemText: intro + ' ' + ask,
      stemHtml: '<p>' + intro + '</p>' + tableHtml + '<p>' + ask + '</p>',
      hasTable: true,
      options: opts.map(function (t) { return { text: t }; }),
      correctIndex: correctIdx,
      answerSource: 'highlight',
      explanation: explanation || ''
    };
  }

  const DISCRETE_MATH_QUIZ = {
    title: 'Toán Rời Rạc — Biểu diễn Đồ thị (23 câu)',
    sourceType: 'PDF Mẫu',
    questions: [
      buildQ(
        '1.2',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_2,
        'Biểu diễn G dưới dạng danh sách cạnh gồm các cạnh theo thứ tự từ điển là:',
        [
          '(1,2), (1,4), (2,3), (2,5), (3,5), (4,5), (4,6) và (5,6).',
          '(1,2), (1,6), (2,3), (2,5), (3,5), (4,5), (4,6) và (5,6).',
          '(1,2), (1,6), (2,3), (2,5), (5,3), (4,5), (4,6) và (5,6).',
          '(1,2), (2,3), (2,5), (3,5), (4,5), (4,6), (1,6) và (5,6).',
          'Các phương án khác đều sai.'
        ],
        1,
        'Xét nửa trên đường chéo chính (i < j) các phần tử bằng 1: (1,2), (1,6), (2,3), (2,5), (3,5), (4,5), (4,6), (5,6).'
      ),
      buildQ(
        '1.4',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_2,
        'Nếu M là ma trận liên thuộc với các cạnh được xét theo thứ tự từ điển của G thì:',
        [
          'M gồm 6 hàng và 8 cột với M[1][2] = M[3][1] = 1.',
          'M gồm 6 hàng và 8 cột với M[2][4] = M[3][4] = 1.',
          'M gồm 6 hàng và 8 cột với M[4][6] = M[5][6] = 1.',
          'M gồm 8 hàng và 6 cột với M[3][5] = M[5][5] = 1.',
          'Các phương án khác đều sai.'
        ],
        2,
        'G có 6 đỉnh và 8 cạnh theo thứ tự từ điển: e1=(1,2), e2=(1,6), e3=(2,3), e4=(2,5), e5=(3,5), e6=(4,5), e7=(4,6), e8=(5,6). Cột 6 ứng với cạnh (4,5) nên M[4][6] = M[5][6] = 1.'
      ),
      buildQ(
        '1.5',
        'Cho đa đồ thị vô hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_5,
        'Chọn phương án đúng khi nói về bậc các đỉnh của G:',
        [
          'deg(1) = 3, deg(2) = 5.',
          'deg(1) = 3, deg(3) = 3.',
          'deg(2) = 5, deg(4) = 4.',
          'deg(5) = 6, deg(6) = 4.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Tổng hàng 1: 0+1+0+0+0+2 = 3 => deg(1)=3. Tổng hàng 2: 1+0+1+0+3+0 = 5 => deg(2)=5.'
      ),
      buildQ(
        '1.6',
        'Cho đa đồ thị vô hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_5,
        'Biểu diễn G dưới dạng danh sách cạnh gồm các cạnh theo thứ tự từ điển là:',
        [
          'Cạnh (1,2), (1,6), (1,6), (2,3), (2,5), (3,5), (4,5), (4,6) và (5,6).',
          '(1,2), (1,6), (1,6), (2,3), (2,5), (2,5), (2,5), (3,5), (4,5), (4,5), (4,6) và (5,6).',
          '(1,2), (1,6), (1,6), (2,3), (2,5), (2,5), (3,5), (4,5), (4,6) và (5,6).',
          '(1,2), (1,6), (1,6), (2,3), (2,5), (2,5), (2,5), (3,5), (4,5), (4,6) và (5,6).',
          'Các phương án khác đều sai.'
        ],
        1,
        'Trong đa đồ thị, A[1][6]=2 (2 cạnh (1,6)), A[2][5]=3 (3 cạnh (2,5)), A[4][5]=2 (2 cạnh (4,5)). Tổng cộng 12 cạnh.'
      ),
      buildQ(
        '1.7',
        'Cho đa đồ thị vô hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_5,
        'Chọn phương án đúng nhất khi nói về danh sách kề của G:',
        [
          'Đỉnh 1 có mặt trong Ke(2) và Ke(6).',
          'Đỉnh 2 có mặt trong Ke(1), Ke(3) và Ke(5).',
          'Đỉnh 5 có mặt trong Ke(2), Ke(3) và Ke(6).',
          'Đỉnh 6 có mặt trong Ke(1), Ke(4) và Ke(5).',
          'Các phương án khác đều sai.'
        ],
        4,
        'Đa đồ thị có cạnh bội nên không biểu diễn bằng danh sách kề chuẩn của đơn đồ thị => Chọn E.'
      ),
      buildQ(
        '1.9',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh:',
        TABLE_1_9,
        'Chọn phương án đúng khi nói về bậc các đỉnh của G:',
        [
          'deg(1) = 2, deg(2) = 2, deg(3) = 3, deg(4) = 4, deg(5) = 3 và deg(6) = 2.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 2, deg(4) = 4, deg(5) = 3 và deg(6) = 2.',
          'deg(1) = 2, deg(2) = 3, deg(3) = 3, deg(4) = 4, deg(5) = 3 và deg(6) = 2.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 3, deg(4) = 4, deg(5) = 4 và deg(6) = 2.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Đếm số lần xuất hiện mỗi đỉnh trong bảng 8 cạnh: đỉnh 1(2), 2(2), 3(3), 4(4), 5(3), 6(2).'
      ),
      buildQ(
        '1.10',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh:',
        TABLE_1_9,
        'Nếu biểu diễn G dưới dạng ma trận kề A thì:',
        [
          'Ma trận A gồm 6 hàng, 6 cột và có cột 1 là (0, 0, 1, 1, 0, 1).',
          'Ma trận A gồm 6 hàng, 6 cột và có cột 2 là (0, 0, 0, 1, 0, 1).',
          'Ma trận A gồm 6 hàng, 6 cột và có hàng 4 là (0, 0, 0, 0, 0, 1).',
          'Ma trận A gồm 6 hàng, 6 cột và có hàng 5 là (1, 0, 0, 0, 0, 1).',
          'Các phương án khác đều sai.'
        ],
        1,
        'Đỉnh 2 kề với đỉnh 4 và đỉnh 6 nên cột 2 (và hàng 2) của ma trận kề A là (0, 0, 0, 1, 0, 1).'
      ),
      buildQ(
        '1.11',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh:',
        TABLE_1_9,
        'Chọn phương án đúng nhất khi nói về danh sách kề của G:',
        [
          'Ke(2) = {1, 4, 6}.',
          'Ke(4) = {1, 2, 3, 6}.',
          'Ke(5) = {3, 4, 6}.',
          'Ke(6) = {2, 3}.',
          'Các phương án khác đều sai.'
        ],
        3,
        'Các cạnh nối với đỉnh 6 là (2,6) và (3,6), do đó Ke(6) = {2, 3}.'
      ),
      buildQ(
        '1.13',
        'Cho đa đồ thị vô hướng G gồm 6 đỉnh và 10 cạnh dưới dạng danh sách cạnh:',
        TABLE_1_13,
        'Chọn phương án đúng khi nói về bậc các đỉnh của G:',
        [
          'deg(1) = 2, deg(2) = 2, deg(3) = 3, deg(4) = 4, deg(5) = 3 và deg(6) = 2.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 2, deg(4) = 4, deg(5) = 3 và deg(6) = 2.',
          'deg(1) = 2, deg(2) = 3, deg(3) = 3, deg(4) = 4, deg(5) = 3 và deg(6) = 2.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 3, deg(4) = 4, deg(5) = 4 và deg(6) = 2.',
          'Các phương án khác đều sai.'
        ],
        4,
        'Đếm bậc thực tế: deg(1)=2, deg(2)=3, deg(3)=4, deg(4)=4, deg(5)=4, deg(6)=3 (tổng bậc = 20). Không khớp A, B, C, D => E.'
      ),
      buildQ(
        '1.14',
        'Cho đa đồ thị vô hướng G gồm 6 đỉnh và 10 cạnh dưới dạng danh sách cạnh:',
        TABLE_1_13,
        'Nếu biểu diễn G dưới dạng ma trận kề A thì:',
        [
          'Ma trận A gồm 6 hàng, 6 cột và có hàng 1 là (0, 0, 1, 1, 0, 1).',
          'Ma trận A gồm 6 hàng, 6 cột và có hàng 2 là (0, 0, 0, 1, 0, 2).',
          'Ma trận A gồm 6 hàng, 6 cột và có hàng 5 là (1, 0, 1, 1, 0, 0).',
          'Ma trận A gồm 6 hàng, 6 cột và có hàng 6 là (0, 3, 2, 0, 0, 0).',
          'Các phương án khác đều sai.'
        ],
        1,
        'Đỉnh 2 có 1 cạnh nối tới 4 và 2 cạnh bội nối tới 6 => hàng 2 của A là (0, 0, 0, 1, 0, 2).'
      ),
      buildQ(
        '1.19',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh dưới dạng danh sách kề:',
        TABLE_1_19,
        'Biểu diễn G dưới dạng danh sách cạnh gồm các cạnh theo thứ tự từ điển là:',
        [
          '(1,2), (1,5), (1,6), (2,5), (3,6), (4,5) và (5,6).',
          '(1,3), (1,5), (1,6), (2,5), (3,6), (4,5) và (5,6).',
          '(1,3), (1,6), (2,5), (3,6), (4,5), (4,6) và (5,6).',
          '(1,3), (1,5), (1,6), (2,5), (3,5), (4,5) và (5,6).',
          'Các phương án khác đều sai.'
        ],
        1,
        'Liệt kê các cặp (u, v) với u < v từ danh sách kề: (1,3), (1,5), (1,6), (2,5), (3,6), (4,5), (5,6).'
      ),
      buildQ(
        '1.20',
        'Cho đơn đồ thị vô hướng G gồm 6 đỉnh dưới dạng danh sách kề:',
        TABLE_1_19,
        'Nếu M là ma trận liên thuộc với các cạnh được xét theo thứ tự từ điển của G thì:',
        [
          'M gồm 6 hàng và 7 cột với M[1][2] = M[2][2] = 1.',
          'M gồm 6 hàng và 7 cột với M[2][4] = M[3][4] = 1.',
          'M gồm 6 hàng và 7 cột với M[4][6] = M[5][6] = 1.',
          'M gồm 7 hàng và 6 cột với M[5][7] = M[6][7] = 1.',
          'Các phương án khác đều sai.'
        ],
        2,
        '7 cạnh theo thứ tự từ điển: e1=(1,3), e2=(1,5), e3=(1,6), e4=(2,5), e5=(3,6), e6=(4,5), e7=(5,6). Cạnh thứ 6 là (4,5) nên M[4][6] = M[5][6] = 1.'
      ),
      buildQ(
        '1.21',
        'Cho đơn đồ thị có hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_21,
        'Chọn phương án đúng khi nói về bán bậc các đỉnh của G:',
        [
          'deg-(1) = 3, deg+(2) = 2, deg-(3) = 1, deg+(4) = 2, deg-(5) = 3 và deg+(6) = 2.',
          'deg+(1) = 3, deg-(2) = 1, deg+(3) = 2, deg-(4) = 1, deg+(5) = 4 và deg-(6) = 2.',
          'deg-(1) = 3, deg+(2) = 2, deg-(3) = 3, deg+(4) = 2, deg-(5) = 2 và deg+(6) = 2.',
          'deg+(1) = 3, deg-(2) = 2, deg+(3) = 2, deg-(4) = 1, deg+(5) = 1 và deg(-6) = 2.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Bán bậc ra deg+(u) = tổng hàng u; bán bậc vào deg-(u) = tổng cột u. Kiểm tra: cột 1 = 3, hàng 2 = 2, cột 3 = 1, hàng 4 = 2, cột 5 = 3, hàng 6 = 2.'
      ),
      buildQ(
        '1.24',
        'Cho đơn đồ thị có hướng G gồm 6 đỉnh dưới dạng ma trận kề:',
        MATRIX_1_21,
        'Nếu M là ma trận liên thuộc với các cạnh được xét theo thứ tự từ điển của G thì:',
        [
          'M gồm 6 hàng và 11 cột với M[1][5] = 1 và M[3][5] = -1.',
          'M gồm 6 hàng và 11 cột với M[1][7] = 1 và M[4][7] = -1.',
          'M gồm 6 hàng và 11 cột với M[6][10] = 1 và M[1][10] = -1.',
          'M gồm 6 hàng và 11 cột với M[5][11] = 1 và M[6][11] = -1.',
          'Các phương án khác đều sai.'
        ],
        2,
        '11 cung theo thứ tự từ điển: 1:(1,2), 2:(1,6), 3:(2,3), 4:(2,5), 5:(3,1), 6:(3,5), 7:(4,1), 8:(4,6), 9:(5,4), 10:(6,1), 11:(6,5). Cung thứ 10 là (6,1): đi ra từ 6 (+1) và đi vào 1 (-1).'
      ),
      buildQ(
        '1.25',
        'Cho đơn đồ thị có hướng G gồm 6 đỉnh và 10 cạnh dưới dạng danh sách cạnh:',
        TABLE_1_25,
        'Chọn phương án đúng khi nói về bán bậc các đỉnh của G:',
        [
          'deg-(1) = 1, deg+(2) = 1, deg-(3) = 1, deg+(4) = 2, deg-(5) = 3 và deg+(6) = 1.',
          'deg+(1) = 2, deg-(2) = 1, deg+(3) = 3, deg-(4) = 2, deg+(5) = 2 và deg-(6) = 2.',
          'deg-(1) = 1, deg+(2) = 2, deg-(3) = 1, deg+(4) = 2, deg-(5) = 3 và deg+(6) = 1.',
          'deg+(1) = 2, deg-(2) = 1, deg+(3) = 2, deg-(4) = 2, deg+(5) = 3 và deg(-6) = 2.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Đếm ở cột Đỉnh đầu (deg+) và Đỉnh cuối (deg-): deg-(1)=1 (từ 5->1), deg+(2)=1 (2->6), deg-(3)=1 (6->3), deg+(4)=2, deg-(5)=3, deg+(6)=1.'
      ),
      buildQ(
        '1.29',
        'Cho đơn đồ thị có hướng G gồm 6 đỉnh dưới dạng danh sách kề:',
        TABLE_1_29,
        'Chọn phương án đúng khi nói về bán bậc các đỉnh của G:',
        [
          'deg-(1) = 1, deg+(2) = 1, deg-(3) = 1, deg+(4) = 2, deg-(5) = 2 và deg+(6) = 1.',
          'deg+(1) = 2, deg-(2) = 1, deg+(3) = 2, deg-(4) = 2, deg+(5) = 1 và deg-(6) = 1.',
          'deg-(1) = 1, deg+(2) = 1, deg-(3) = 2, deg+(4) = 2, deg-(5) = 2 và deg+(6) = 1.',
          'deg+(1) = 2, deg-(2) = 1, deg+(3) = 1, deg-(4) = 2, deg+(5) = 2 và deg(-6) = 1.',
          'Các phương án khác đều sai.'
        ],
        0,
        'deg+(u) = |Ke(u)|; deg-(v) = số lần v xuất hiện trong các tập Ke(u). Ta có deg-(1)=1, deg+(2)=1, deg-(3)=1, deg+(4)=2, deg-(5)=2, deg+(6)=1.'
      ),
      buildQ(
        '1.32',
        'Cho đơn đồ thị có hướng G gồm 6 đỉnh dưới dạng danh sách kề:',
        TABLE_1_29,
        'Nếu M là ma trận liên thuộc với các cạnh được xét theo thứ tự từ điển của G thì:',
        [
          'M gồm 6 hàng và 8 cột với M[1][3] = 1 và M[5][3] = -1.',
          'M gồm 6 hàng và 8 cột với M[1][5] = 1 và M[4][5] = -1.',
          'M gồm 6 hàng và 8 cột với M[5][7] = 1 và M[2][7] = -1.',
          'M gồm 6 hàng và 8 cột với M[4][8] = 1 và M[6][8] = -1.',
          'Các phương án khác đều sai.'
        ],
        2,
        '8 cung theo thứ tự từ điển: 1:(1,3), 2:(1,5), 3:(2,4), 4:(3,6), 5:(4,1), 6:(4,5), 7:(5,2), 8:(6,4). Cung thứ 7 là (5,2) => M[5][7]=1 và M[2][7]=-1.'
      ),
      buildQ(
        '1.34',
        'Cho đơn đồ thị vô hướng có trọng số G dưới dạng ma trận trọng số:',
        MATRIX_1_34,
        'Nếu biểu diễn G dưới dạng danh sách cạnh với trọng số thì:',
        [
          'G gồm 7 cạnh, trong đó cạnh thứ 2 là (1,3) với trọng số 3.',
          'G gồm 8 cạnh, trong đó cạnh thứ 4 là (2,6) với trọng số 7.',
          'G gồm 7 cạnh, trong đó cạnh thứ 5 là (3,5) với trọng số 5.',
          'G gồm 8 cạnh, trong đó cạnh thứ 7 là (4,6) với trọng số 1.',
          'Các phương án khác đều sai.'
        ],
        1,
        'Các cạnh vô hướng (i < j, trọng số khác 0 và ∞): 1:(1,2;2), 2:(1,3;3), 3:(1,6;6), 4:(2,6;7), 5:(3,5;5), 6:(3,6;4), 7:(4,5;2), 8:(4,6;1). Tổng 8 cạnh, cạnh thứ 4 là (2,6) trọng số 7.'
      ),
      buildQ(
        '1.35',
        'Cho đơn đồ thị vô hướng có trọng số G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh với trọng số:',
        TABLE_1_35,
        'Chọn phương án đúng khi nói về bậc các đỉnh của G:',
        [
          'deg(1) = 2, deg(2) = 2, deg(3) = 4, deg(4) = 2, deg(5) = 3 và deg(6) = 3.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 3, deg(4) = 2, deg(5) = 3 và deg(6) = 3.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 4, deg(4) = 3, deg(5) = 3 và deg(6) = 3.',
          'deg(1) = 2, deg(2) = 2, deg(3) = 4, deg(4) = 2, deg(5) = 3 và deg(6) = 2.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Đếm số cạnh liên thuộc mỗi đỉnh (không phụ thuộc trọng số): deg(1)=2, deg(2)=2, deg(3)=4, deg(4)=2, deg(5)=3, deg(6)=3.'
      ),
      buildQ(
        '1.36',
        'Cho đơn đồ thị vô hướng có trọng số G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh với trọng số:',
        TABLE_1_35,
        'Chọn phương án đúng nhất khi về dạng ma trận trọng số A của G:',
        [
          'Ma trận A gồm 6 hàng, 6 cột và có A[2][4] = 8.',
          'Ma trận A gồm 6 hàng, 6 cột và có A[3][2] = 6.',
          'Ma trận A gồm 6 hàng, 6 cột và có A[5][3] = 4.',
          'Ma trận A gồm 6 hàng, 6 cột và có A[6][5] = 3.',
          'Các phương án khác đều đúng.'
        ],
        4,
        'Vì đồ thị vô hướng nên ma trận trọng số đối xứng A[u][v] = A[v][u]: A[2][4]=8, A[3][2]=A[2][3]=6, A[5][3]=A[3][5]=4, A[6][5]=A[5][6]=3. Cả A, B, C, D đều đúng => Chọn E.'
      ),
      buildQ(
        '1.37',
        'Cho đơn đồ thị có hướng có trọng số G dưới dạng ma trận trọng số:',
        MATRIX_1_37,
        'Chọn phương án đúng khi nói về bán bậc các đỉnh của G:',
        [
          'deg-(1) = 1, deg+(2) = 1, deg-(3) = 3, deg+(4) = 1, deg-(5) = 2 và deg+(6) = 3.',
          'deg+(1) = 2, deg-(2) = 1, deg+(3) = 1, deg-(4) = 1, deg+(5) = 2 và deg-(6) = 1.',
          'deg-(1) = 1, deg+(2) = 2, deg-(3) = 2, deg+(4) = 1, deg-(5) = 2 và deg+(6) = 3.',
          'deg+(1) = 2, deg-(2) = 2, deg+(3) = 1, deg-(4) = 1, deg+(5) = 1 và deg(-6) = 2.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Số phần tử khác 0 và khác ∞ trên cột u là deg-(u), trên hàng u là deg+(u): cột 1 có 1 (ở hàng 5), hàng 2 có 1 (ở cột 3), cột 3 có 3 (hàng 1,2,5), hàng 4 có 1, cột 5 có 2, hàng 6 có 3.'
      ),
      buildQ(
        '1.39',
        'Cho đơn đồ thị có hướng có trọng số G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh với trọng số:',
        TABLE_1_39,
        'Chọn phương án đúng khi nói về bán bậc các đỉnh của G:',
        [
          'deg-(1) = 2, deg+(2) = 1, deg-(3) = 1, deg+(4) = 1, deg-(5) = 1 và deg+(6) = 1.',
          'deg+(1) = 1, deg-(2) = 1, deg+(3) = 2, deg-(4) = 2, deg+(5) = 1 và deg-(6) = 1.',
          'deg-(1) = 2, deg+(2) = 1, deg-(3) = 1, deg+(4) = 2, deg-(5) = 1 và deg+(6) = 1.',
          'deg+(1) = 1, deg-(2) = 1, deg+(3) = 3, deg-(4) = 1, deg+(5) = 1 và deg(-6) = 1.',
          'Các phương án khác đều sai.'
        ],
        0,
        'Từ bảng 8 cung có hướng: đi vào 1 có (4,1) và (6,1) => deg-(1)=2; đi ra từ 2 có (2,4) => deg+(2)=1; đi vào 3 có (5,3) => deg-(3)=1; deg+(4)=1; deg-(5)=1; deg+(6)=1.'
      ),
      buildQ(
        '1.40',
        'Cho đơn đồ thị có hướng có trọng số G gồm 6 đỉnh và 8 cạnh dưới dạng danh sách cạnh với trọng số:',
        TABLE_1_39,
        'Chọn phương án đúng nhất khi về dạng ma trận trọng số A của G:',
        [
          'Ma trận A gồm 6 hàng, 6 cột và có A[2][4] = 1.',
          'Ma trận A gồm 6 hàng, 6 cột và có A[3][6] = 5.',
          'Ma trận A gồm 6 hàng, 6 cột và có A[5][3] = 4.',
          'Ma trận A gồm 6 hàng, 6 cột và có A[6][1] = 2.',
          'Các phương án khác đều đúng.'
        ],
        4,
        'Đối chiếu bảng cung có hướng: (2,4) trọng số 1, (3,6) trọng số 5, (5,3) trọng số 4, (6,1) trọng số 2 => Cả 4 phương án A, B, C, D đều đúng => Chọn E.'
      )
    ]
  };

  global.SampleQuizData = {
    getDiscreteMathQuiz: function () {
      return JSON.parse(JSON.stringify(DISCRETE_MATH_QUIZ));
    }
  };
})(window);
