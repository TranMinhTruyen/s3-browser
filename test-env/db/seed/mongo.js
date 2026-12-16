// Dữ liệu mẫu cho MongoDB (database demo), nạp bằng `sh scripts/test-env.sh seed` qua mongosh.
// Cùng nội dung với dữ liệu SQL nhưng theo cấu trúc document: sản phẩm được nhúng trong từng đơn hàng.
// Các giá trị được tạo có thể lặp lại và không phải dữ liệu thật.
const d = db.getSiblingDB('demo');
const pick = (list, i) => list[i % list.length];
const hours = h => new Date(Date.UTC(2025, 0, 1) + h * 3600e3);

d.customers.insertMany(
  Array.from({ length: 200 }, (_, k) => {
    const i = k + 1;
    return {
      _id: i,
      name: `Customer ${i}`,
      email: `customer${i}@example.com`,
      country: pick(['VN', 'US', 'JP', 'DE', 'FR', 'GB'], i),
      isActive: i % 7 !== 0,
      ...(i % 5 === 0 ? { note: `Note for customer ${i}` } : {}),
      createdAt: hours(i * 13),
    };
  })
);
d.customers.createIndex({ email: 1 }, { unique: true });

const products = Array.from({ length: 50 }, (_, k) => {
  const i = k + 1;
  const price = 5 + ((i * 37) % 500) + (i % 100) / 100;
  return {
    _id: i,
    sku: `SKU-${String(i).padStart(4, '0')}`,
    name: `Product ${i}`,
    price: Decimal128(price.toFixed(2)),
    stock: (i * 7) % 120,
    ...(i % 4 !== 0 ? { attrs: { color: pick(['red', 'green', 'blue'], i), weightKg: i / 10 } } : {}),
    thumbnail: BinData(0, Buffer.from([0, 0, 0, i]).toString('base64')),
    _price: price,
  };
});
d.products.insertMany(products.map(({ _price, ...p }) => p));

d.orders.insertMany(
  Array.from({ length: 2000 }, (_, k) => {
    const i = k + 1;
    // Mỗi đơn hàng có từ 1 đến 3 sản phẩm khác nhau, giống cách chọn trong dữ liệu SQL.
    const items = Array.from({ length: 1 + (i % 3) }, (_, j) => {
      const p = products[(i + (j + 1) * 17) % 50];
      return { productId: p._id, qty: 1 + ((i + j + 1) % 5), unitPrice: p.price, _line: (1 + ((i + j + 1) % 5)) * p._price };
    });
    return {
      _id: i,
      customerId: 1 + ((i * 7) % 200),
      status: pick(['new', 'paid', 'shipped', 'cancelled'], i),
      orderedAt: new Date(Date.UTC(2025, 5, 1) + i * 3 * 3600e3),
      items: items.map(({ _line, ...it }) => it),
      total: Decimal128(items.reduce((s, it) => s + it._line, 0).toFixed(2)),
    };
  })
);
d.orders.createIndex({ customerId: 1 });

d.events.insertMany(
  Array.from({ length: 10000 }, (_, k) => {
    const i = k + 1;
    return {
      _id: i,
      kind: pick(['login', 'logout', 'view', 'click', 'purchase'], i),
      payload: { seq: i },
      createdAt: new Date(Date.UTC(2025, 0, 1) + i * 60e3),
    };
  })
);

// ---------------------------------------------------------------- Quan hệ mở rộng (cùng dữ liệu với các bảng SQL)
// Tham chiếu bằng _id (dùng được với $lookup) thay vì nhúng: cây danh mục, n-n qua product_categories,
// 1-1 customer_profiles dùng chung _id với customers, _id ghép ở product_categories và inventory,
// vòng departments.headEmployeeId <-> employees.departmentId, view v_employees nối bằng $lookup.
// Tham chiếu "đã bị xoá" (ON DELETE SET NULL ở SQL) để null; trường tuỳ chọn không có giá trị thì bỏ hẳn.
const range = (n, f) => Array.from({ length: n }, (_, k) => f(k + 1)).filter(Boolean);
const at = (y, m, d, h) => new Date(Date.UTC(y, m - 1, d) + h * 3600e3);
const orderedAt = i => new Date(Date.UTC(2025, 5, 1) + i * 3 * 3600e3);
const statusOf = i => pick(['new', 'paid', 'shipped', 'cancelled'], i);

// Cây danh mục: 1-4 gốc, 5-12 con của gốc, 13-20 cháu.
d.categories.insertMany(
  range(20, i => ({ _id: i, parentId: i <= 4 ? null : i <= 12 ? 1 + ((i - 5) % 4) : i - 8, name: `Category ${i}` }))
);
d.categories.createIndex({ parentId: 1 });

// Mỗi sản phẩm thuộc 1 danh mục con hoặc cháu, sản phẩm chia hết cho 3 thuộc thêm 1 danh mục gốc.
d.product_categories.insertMany([
  ...range(50, p => ({ _id: { productId: p, categoryId: 5 + (p % 16) } })),
  ...range(50, p => p % 3 === 0 && { _id: { productId: p, categoryId: 1 + (p % 4) } }),
]);
d.product_categories.createIndex({ '_id.categoryId': 1 });

// 1-1 tuỳ chọn: khách hàng chia hết cho 3 không có hồ sơ.
d.customer_profiles.insertMany(
  range(200, i =>
    i % 3 !== 0 && {
      _id: i,
      birthday: new Date(Date.UTC(1970, 0, 1) + i * 97 * 24 * 3600e3),
      ...(i % 4 !== 0 ? { phone: `+84-90-${String(i).padStart(4, '0')}` } : {}),
    }
  )
);

// Mọi khách hàng có địa chỉ nhà (id lẻ), khách hàng chẵn có thêm địa chỉ công ty (id chẵn).
d.addresses.insertMany(
  range(400, id => {
    const c = Math.ceil(id / 2);
    const k = 2 - (id % 2);
    return (k === 1 || c % 2 === 0) && {
      _id: id,
      customerId: c,
      kind: k === 1 ? 'home' : 'work',
      line1: `${c * 7 + k} Main Street`,
      city: pick(['Ha Noi', 'Ho Chi Minh', 'Da Nang', 'Tokyo', 'Berlin'], c),
    };
  })
);
d.addresses.createIndex({ customerId: 1 });

// Đơn đã giao có một lần giao; vài lần giao không còn địa chỉ.
d.shipments.insertMany(
  range(2000, i =>
    statusOf(i) === 'shipped' && {
      _id: i,
      orderId: i,
      addressId: i % 10 !== 2 ? 2 * (1 + ((i * 7) % 200)) - 1 : null,
      carrier: pick(['DHL', 'FedEx', 'VNPost'], i),
      shippedAt: new Date(orderedAt(i).getTime() + 24 * 3600e3),
    }
  )
);
d.shipments.createIndex({ orderId: 1 }, { unique: true });

// Trưởng phòng là một nhân viên của chính phòng đó.
d.departments.insertMany(
  [
    [1, null, 'Head office'], [2, 1, 'Sales'], [3, 1, 'Operations'],
    [4, 2, 'Online sales'], [5, 3, 'Warehouse'], [6, 3, 'Support'],
  ].map(([_id, parentId, name]) => ({ _id, parentId, name, headEmployeeId: _id === 1 ? 6 : _id - 1 }))
);

d.employees.insertMany(
  range(40, i => ({
    _id: i,
    departmentId: 1 + (i % 6),
    managerId: i > 1 ? Math.max(1, Math.floor(i / 4)) : null,
    name: `Employee ${i}`,
    email: `employee${i}@example.com`,
    hiredOn: new Date(Date.UTC(2020, 0, 1) + i * 30 * 24 * 3600e3),
  }))
);
d.employees.createIndex({ email: 1 }, { unique: true });
d.employees.createIndex({ departmentId: 1 });
d.employees.createIndex({ managerId: 1 });

d.warehouses.insertMany([
  { _id: 1, code: 'SGN', city: 'Ho Chi Minh' },
  { _id: 2, code: 'HAN', city: 'Ha Noi' },
  { _id: 3, code: 'DAD', city: 'Da Nang' },
]);

// Không phải kho nào cũng có mọi sản phẩm; 4 lần nhập/xuất cho mỗi dòng tồn kho, vài lần không ghi nhân viên.
const inventory = [1, 2, 3].flatMap(w => range(50, p => (p + w) % 5 !== 0 && { w, p }));
d.inventory.insertMany(inventory.map(({ w, p }) => ({ _id: { warehouseId: w, productId: p }, qty: (p * w * 13) % 200 })));
d.stock_movements.insertMany(
  inventory.flatMap(({ w, p }, n) =>
    [1, 2, 3, 4].map(k => ({
      _id: n * 4 + k,
      warehouseId: w,
      productId: p,
      employeeId: (p + k) % 10 !== 0 ? 1 + ((p * k) % 40) : null,
      qtyChange: k % 2 === 1 ? 10 * k : -3 * k,
      movedAt: at(2025, 3, 1, (p * 4 + k) * 5),
    }))
  )
);
d.stock_movements.createIndex({ warehouseId: 1, productId: 1 });

d.reviews.insertMany(
  range(300, i => ({
    _id: i,
    productId: 1 + ((i * 3) % 50),
    customerId: i % 9 !== 0 ? 1 + ((i * 11) % 200) : null,
    rating: 1 + (i % 5),
    ...(i % 4 !== 0 ? { body: `Review ${i}` } : {}),
    createdAt: at(2025, 7, 1, i * 7),
  }))
);
d.reviews.createIndex({ productId: 1 });

// Lịch sử trạng thái suy từ trạng thái hiện tại của đơn hàng (SQL: audit.order_status_history).
let historyId = 0;
d.order_status_history.insertMany(
  range(2000, i => {
    const s = statusOf(i);
    const t = h => new Date(orderedAt(i).getTime() + h * 3600e3);
    const by = 1 + (i % 40);
    const steps = [[null, 'new', null, 0]];
    if (s === 'paid' || s === 'shipped') steps.push(['new', 'paid', by, 1]);
    if (s === 'shipped') steps.push(['paid', 'shipped', by, 24]);
    if (s === 'cancelled') steps.push(['new', 'cancelled', null, 2]);
    return steps.map(([oldStatus, newStatus, changedBy, h]) => ({
      _id: ++historyId,
      orderId: i,
      oldStatus,
      newStatus,
      changedBy,
      changedAt: t(h),
    }));
  }).flat()
);
d.order_status_history.createIndex({ orderId: 1 });

d.createView('v_employees', 'employees', [
  { $lookup: { from: 'departments', localField: 'departmentId', foreignField: '_id', as: 'd' } },
  { $unwind: '$d' },
  { $lookup: { from: 'employees', localField: 'managerId', foreignField: '_id', as: 'm' } },
  { $lookup: { from: 'employees', localField: 'd.headEmployeeId', foreignField: '_id', as: 'h' } },
  {
    $project: {
      name: 1,
      department: '$d.name',
      manager: { $first: '$m.name' },
      departmentHead: { $first: '$h.name' },
    },
  },
]);

print('demo: ' + d.getCollectionNames().sort().join(', '));
