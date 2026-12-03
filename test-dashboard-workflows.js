const assert = require('node:assert/strict');
const models = require('./models');
const { createToken } = require('./util/customerAuth');
const {
  requestCustomerBookingReschedule,
  updateCustomerBooking,
} = require('./controllers/bookingController');

const customer = { id: 'customer-1', email: 'customer@example.com' };
const token = createToken(customer.email);
const futureDate = '2027-01-01';
let groomingBooking;
let hotelBooking;

models.Customer.findOne = async () => customer;
models.GroomingAppointment.findByPk = async () => groomingBooking;
models.HotelReservation.findByPk = async () => hotelBooking;

const invoke = async (handler, bookingType, bookingId) => {
  let statusCode = 200;
  let body;
  const res = {
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
  };
  await handler({
    params: { bookingType, id: bookingId },
    headers: { cookie: `customer_token=${encodeURIComponent(token)}` },
    body: {},
  }, res, (error) => { throw error; });
  return { statusCode, body };
};

(async () => {
  groomingBooking = {
    id: 'g-confirmed', customerId: customer.id, status: 'confirmed',
    paymentMethod: 'cash', paymentStatus: 'unpaid', date: futureDate, time: '10:00',
  };
  const groomingRequest = await invoke(requestCustomerBookingReschedule, 'grooming', groomingBooking.id);
  assert.equal(groomingRequest.statusCode, 409);

  hotelBooking = {
    id: 'h-reserved', customerId: customer.id, status: 'reserved',
    paymentMethod: 'cash', paymentStatus: 'unpaid', checkIn: futureDate, checkInTime: '10:00',
  };
  const hotelRequest = await invoke(requestCustomerBookingReschedule, 'hotel', hotelBooking.id);
  assert.equal(hotelRequest.statusCode, 409);

  const directUpdate = await invoke(updateCustomerBooking, 'grooming', groomingBooking.id);
  assert.equal(directUpdate.statusCode, 409);

  groomingBooking = {
    id: 'g-confirmed-at', customerId: customer.id, status: 'pending', confirmedAt: new Date(),
    paymentMethod: 'cash', paymentStatus: 'unpaid', date: futureDate, time: '10:00',
  };
  const confirmedAtRequest = await invoke(requestCustomerBookingReschedule, 'grooming', groomingBooking.id);
  assert.equal(confirmedAtRequest.statusCode, 409);

  groomingBooking = {
    id: 'g-pending', customerId: customer.id, status: 'pending',
    paymentMethod: 'cash', paymentStatus: 'unpaid', date: futureDate, time: '10:00',
  };
  const pendingRequest = await invoke(requestCustomerBookingReschedule, 'grooming', groomingBooking.id);
  assert.equal(pendingRequest.statusCode, 400);
  assert.match(pendingRequest.body.error, /valid appointment date/i);

  console.log('Reschedule eligibility checks passed: accepted and confirmed bookings blocked; pending bookings reach validation.');
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
