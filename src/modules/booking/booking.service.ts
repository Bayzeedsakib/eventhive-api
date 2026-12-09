import { pool } from "../../db";
import AppError from "../../utils/AppError";
import { IBookings } from "./booking.interface";

const createBookingIntoDB = async (payload: IBookings, userId: number) => {
  if (!payload) {
    throw new AppError(400, "event_id and tickets_booked are required");
  }
  const { event_id, tickets_booked } = payload;

  if (
    !Number.isInteger(event_id) ||
    !Number.isInteger(tickets_booked) ||
    event_id <= 0 ||
    tickets_booked <= 0
  ) {
    throw new AppError(
      400,
      "event_id and tickets_booked must be positive whole numbers",
    );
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
      throw new AppError(400, "Not enough seats available");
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

export const bookingService = {
  createBookingIntoDB,
};
