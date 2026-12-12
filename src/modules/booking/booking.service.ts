import { pool } from "../../config/db";
import AppError from "../../utils/AppError";
import validateId from "../../utils/validateId";
import { MAX_INT } from "../../utils/limits";
import { IBookings } from "./booking.interface";

const createBookingIntoDB = async (payload: IBookings, userId: number) => {
  if (!payload) {
    throw new AppError(400, "event_id and tickets_booked are required");
  }
  const { event_id, tickets_booked } = payload;

  if (!Number.isInteger(event_id) || event_id <= 0 || event_id > MAX_INT) {
    throw new AppError(400, "Validation Error", [
      {
        field: "event_id",
        message: "event_id must be a positive whole number",
      },
    ]);
  }

  if (
    !Number.isInteger(tickets_booked) ||
    tickets_booked <= 0 ||
    tickets_booked > MAX_INT
  ) {
    throw new AppError(400, "Validation Error", [
      {
        field: "tickets_booked",
        message: "tickets_booked must be a whole number, at least 1",
      },
    ]);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const eventResult = await client.query(
      `SELECT id, organizer_id, date, available_seats, price
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [event_id],
    );

    if (eventResult.rows.length === 0) {
      throw new AppError(404, "Event not found");
    }
    const event = eventResult.rows[0];
    if (event.organizer_id === userId) {
      throw new AppError(403, "You cannot book tickets for your own event");
    }
    if (event.date.getTime() < Date.now()) {
      throw new AppError(
        400,
        "Cannot book tickets for an event that has already passed",
      );
    }
    if (event.available_seats < tickets_booked) {
      throw new AppError(400, "Insufficient available seats for this event");
    }
    const totalPrice = Number(event.price) * tickets_booked;
    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1,
           updated_at = NOW()
       WHERE id = $2`,
      [tickets_booked, event_id],
    );

    const bookingResult = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price)
       VALUES ($1, $2, $3, $4)
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [event_id, userId, tickets_booked, totalPrice],
    );
    await client.query("COMMIT");

    return bookingResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getMyBookingsFromDB = async (userId: number) => {
  const result = await pool.query(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title, e.date, e.location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.title,
      date: row.date,
      location: row.location,
    },

    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};

const cancelBookingInDB = async (id: string, userId: number) => {
  validateId(id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const bookingResult = await client.query(
      `SELECT id, event_id, attendee_id, tickets_booked, status
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );

    if (bookingResult.rows.length === 0) {
      throw new AppError(404, "Booking not found");
    }
    const booking = bookingResult.rows[0];
    if (booking.attendee_id !== userId) {
      throw new AppError(403, "You can only cancel your own bookings");
    }

    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }
    const eventResult = await client.query(
      `SELECT id, date
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [booking.event_id],
    );
    const event = eventResult.rows[0];
    if (event.date.getTime() < Date.now()) {
      throw new AppError(
        400,
        "Cannot cancel a booking after the event has started",
      );
    }
    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1,
           updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id],
    );
    const cancelledResult = await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [id],
    );
    await client.query("COMMIT");

    return cancelledResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const bookingService = {
  createBookingIntoDB,
  getMyBookingsFromDB,
  cancelBookingInDB,
};
