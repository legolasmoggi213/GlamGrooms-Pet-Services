const assert = require('node:assert/strict');
const models = require('./models');
const adminController = require('./controllers/adminController');

const now = new Date();
const grooming = [
  { id: 'g-pos', status: 'completed', paymentStatus: 'paid', paymentMethod: 'cash', price: 50, service: 'grooming-basic-m', checkedOutAt: now, updatedAt: now },
  { id: 'g-counter', status: 'completed', paymentStatus: 'paid', paymentMethod: 'cash', price: 125, service: 'grooming-full-m', checkedOutAt: now, updatedAt: now },
  { id: 'g-active', status: 'in-progress', paymentStatus: 'paid', paymentMethod: 'cash', price: 80, service: 'grooming-full-s', paymentPaidAt: now, updatedAt: now },
  { id: 'g-online', status: 'completed', paymentStatus: 'paid', paymentMethod: 'qrph', price: 300, service: 'grooming-basic-s', checkedOutAt: now, updatedAt: now },
  { id: 'g-unpaid', status: 'completed', paymentStatus: 'unpaid', paymentMethod: 'cash', price: 700, service: 'grooming-basic-s', checkedOutAt: now, updatedAt: now },
];
const hotel = [
  { id: 'h-pos', status: 'checked-out', paymentStatus: 'paid', paymentMethod: 'cash', totalPrice: 75, roomType: 'staycation-standard', checkedOutAt: now, updatedAt: now },
  { id: 'h-counter', status: 'checked-out', paymentStatus: 'paid', paymentMethod: 'cash', totalPrice: 200, roomType: 'staycation-deluxe', checkedOutAt: now, updatedAt: now },
  { id: 'h-active', status: 'checked-in', paymentStatus: 'paid', paymentMethod: 'cash', totalPrice: 60, roomType: 'staycation-standard', paymentPaidAt: now, updatedAt: now },
  { id: 'h-online', status: 'checked-out', paymentStatus: 'paid', paymentMethod: 'qrph', totalPrice: 500, roomType: 'staycation-standard', checkedOutAt: now, updatedAt: now },
];
const cashTransactions = [
  {
    id: 'pos-sale', type: 'walk-in', paymentStatus: 'paid', paymentMethod: 'cash', amount: 125, paidAt: now,
    bookingReferences: [{ type: 'grooming', id: 'g-pos' }, { type: 'hotel', id: 'h-pos' }],
  },
  { id: 'online-pos-sale', type: 'walk-in', paymentStatus: 'paid', paymentMethod: 'qrph', amount: 90, paidAt: now, items: [] },
  { id: 'product-sale', type: 'walk-in', paymentStatus: 'paid', paymentMethod: 'cash', amount: 35, paidAt: now, items: [] },
];

const matches = (records, where = {}) => records.filter((record) => Object.entries(where).every(([field, expected]) => (
  Array.isArray(expected) ? expected.includes(record[field]) : record[field] === expected
)));
models.Customer.count = async () => 1;
models.Customer.findAll = async () => [];
models.Pet.count = async () => 1;
models.Pet.findAll = async () => [];
models.GroomingAppointment.count = async () => 0;
models.GroomingAppointment.findAll = async ({ where } = {}) => matches(grooming, where);
models.HotelReservation.count = async () => 0;
models.HotelReservation.findAll = async ({ where } = {}) => matches(hotel, where);
models.CashTransaction.findAll = async ({ where } = {}) => matches(cashTransactions, where);

const invoke = async (handler, query = {}) => {
  let body;
  let status = 200;
  await handler(
    { query },
    {
      status(code) { status = code; return this; },
      json(value) { body = value; return this; },
    },
    (error) => { throw error; },
  );
  assert.equal(status, 200);
  return body;
};

(async () => {
  const stats = await invoke(adminController.getStats);
  assert.equal(stats.walkInRevenue, 715);

  const revenue = await invoke(adminController.getRevenueAnalytics, { period: 'daily' });
  assert.equal(revenue.totals.walkIn, 715);
  assert.equal(revenue.walkIn.reduce((sum, bucket) => sum + bucket.revenue, 0), 715);
  assert.equal(revenue.totals.combined, stats.totalRevenue);
  assert.deepEqual(revenue.paymentSummary.grooming, { cash: 955, online: 300 });
  assert.deepEqual(revenue.paymentSummary.hotel, { cash: 335, online: 500 });
  assert.deepEqual(revenue.paymentSummary.walkIn, { cash: 625, online: 90 });

  const groomingReport = await invoke(adminController.getOperationalReport, { type: 'grooming' });
  assert.equal(groomingReport.rows.length, 4);
  assert.deepEqual(groomingReport.paymentSummary, { cash: 255, online: 300 });
  assert.deepEqual([...new Set(groomingReport.rows.map((row) => row[6]))].sort(), ['CASH', 'ONLINE PAYMENT']);
  assert.ok(groomingReport.rows.some((row) => row[0] === 'g-online'));

  const hotelReport = await invoke(adminController.getOperationalReport, { type: 'hotel' });
  assert.equal(hotelReport.rows.length, 4);
  assert.deepEqual(hotelReport.paymentSummary, { cash: 335, online: 500 });
  assert.deepEqual([...new Set(hotelReport.rows.map((row) => row[7]))].sort(), ['CASH', 'ONLINE PAYMENT']);
  assert.ok(hotelReport.rows.some((row) => row[0] === 'h-online'));

  const sales = await invoke(adminController.getWalkInSalesAnalytics, { period: 'daily' });
  assert.equal(sales.allTimeSales, 715);
  assert.equal(sales.allTimeTransactions, 7);

  const breakdown = await invoke(adminController.getRevenueBreakdown);
  assert.equal(breakdown.overTheCounter.reduce((sum, item) => sum + item.revenue, 0), 715);

  const report = await invoke(adminController.getOperationalReport, { type: 'walkin' });
  assert.equal(report.rows.length, 7);
  assert.equal(report.rows.reduce((sum, row) => sum + Number(row[6]), 0), 715);
  assert.deepEqual(report.paymentSummary, { cash: 625, online: 90 });
  console.log('Walk-in revenue checks passed across admin/staff dashboards, analytics, breakdown, and report.');
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
