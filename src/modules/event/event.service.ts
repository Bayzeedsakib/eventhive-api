import { pool } from "../../config/db";
import AppError from "../../utils/AppError";
import validateId from "../../utils/validateId";
import { MAX_INT, MAX_PRICE } from "../../utils/limits";
import { IEvents } from "./event.interface";

const fieldError = (field: string, message: string) => {
  return new AppError(400, "Validation Error", [{ field, message }]);
};

const checkText = (field: string, value: unknown, maxLength?: number) => {
  if (typeof value !== "string" || value.trim() === "") {
    throw fieldError(field, `${field} must be a non empty string`);
  }
  if (maxLength && value.length > maxLength) {
    throw fieldError(field, `${field} must be at most ${maxLength} characters`);
  }
};

// Accepts dates like "2026-12-10" or "2026-12-10T10:00:00.000Z".
// JavaScript turns "2026-02-30" into March 2, so the day is checked too.
const checkDate = (date: unknown) => {
  if (typeof date !== "string") {
    throw fieldError("date", "date must be a valid date string");
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match || isNaN(new Date(date).getTime())) {
    throw fieldError("date", "date must be a valid date string");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw fieldError("date", "date does not exist in the calendar");
  }
};

const checkTotalSeats = (total_seats: unknown) => {
  if (
    typeof total_seats !== "number" ||
    !Number.isInteger(total_seats) ||
    total_seats <= 0
  ) {
    throw fieldError(
      "total_seats",
      "total_seats must be a whole number greater than 0",
    );
  }
  if (total_seats > MAX_INT) {
    throw fieldError("total_seats", "total_seats is too large");
  }
};

const checkPrice = (price: unknown) => {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    throw fieldError("price", "price must be a number, 0 or greater");
  }
  if (price > MAX_PRICE) {
    throw fieldError("price", `price cannot be more than ${MAX_PRICE}`);
  }
  if (Number(price.toFixed(2)) !== price) {
    throw fieldError("price", "price can have at most 2 decimal places");
  }
};

const createEventIntoDB = async (payload: IEvents, organizerId: number) => {
  if (!payload || typeof payload !== "object") {
    throw new AppError(400, "Validation failed. Requirement missing");
  }

  const { title, description, category, date, location, total_seats, price } =
    payload;

  //   console.log(payload);

  checkText("title", title, 255);
  checkText("description", description);
  checkText("category", category, 100);
  checkText("location", location, 255);
  checkDate(date);
  checkTotalSeats(total_seats);
  checkPrice(price);
  //   console.log(payload);

  const event = await pool.query(
    `
        INSERT INTO events(title, description, category, date, location, total_seats, available_seats, price, organizer_id) VALUES
        ($1, $2, $3, $4, $5, $6, $6, $7, $8) RETURNING *
        `,
    [
      title,
      description,
      category,
      date,
      location,
      total_seats,
      price,
      organizerId,
    ],
  );
  return event.rows[0];
};

const getAllEventFromDB = async (search: unknown) => {
  if (typeof search === "string" && search.trim() !== "") {
    const event = await pool.query(
      `
        SELECT * FROM events
        WHERE title ILIKE $1 OR description ILIKE $1
        ORDER BY created_at DESC
        `,
      [`%${search.trim()}%`],
    );

    return event.rows;
  }
  const event = await pool.query(
    `SELECT * FROM events  ORDER BY created_at DESC`,
  );
  return event.rows;
};

const getEventByIdFromDB = async (id: string) => {
  validateId(id);
  const eventResult = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    id,
  ]);

  if (eventResult.rows.length === 0) {
    throw new AppError(404, "Event not found");
  }
  const event = eventResult.rows[0];
  const organizerResult = await pool.query(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [event.organizer_id],
  );
  const { created_at, updated_at, ...rest } = event;
  return {
    ...rest,
    organizer: organizerResult.rows[0],
    created_at,
    updated_at,
  };
};

const updateEventToDB = async (
  id: string,
  payload: Partial<IEvents>,
  userId: number,
) => {
  validateId(id);

  const found = await pool.query(
    `SELECT organizer_id FROM events WHERE id = $1`,
    [id],
  );
  // console.log({ foundRows: found.rows });
  if (found.rows.length === 0) {
    throw new AppError(404, "Event not found");
  }
  if (found.rows[0].organizer_id !== userId) {
    throw new AppError(403, "You can only update your own events");
  }

  if (!payload || typeof payload !== "object") {
    throw new AppError(400, "Update failed. Requirement missing");
  }
  const { title, description, category, date, location, total_seats, price } =
    payload;

  if (
    title === undefined &&
    description === undefined &&
    category === undefined &&
    date === undefined &&
    location === undefined &&
    total_seats === undefined &&
    price === undefined
  ) {
    throw new AppError(400, "Provide at least one field to update");
  }

  if (title !== undefined) checkText("title", title, 255);
  if (description !== undefined) checkText("description", description);
  if (category !== undefined) checkText("category", category, 100);
  if (location !== undefined) checkText("location", location, 255);
  if (date !== undefined) checkDate(date);
  if (total_seats !== undefined) checkTotalSeats(total_seats);
  if (price !== undefined) checkPrice(price);

  // Lock the event row so no booking or cancel can change the seat
  // count between counting sold tickets and saving the update.
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const locked = await client.query(
      `SELECT id FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (locked.rows.length === 0) {
      throw new AppError(404, "Event not found");
    }

    let newAvailable: number | null = null;
    if (total_seats !== undefined) {
      const soldResult = await client.query(
        `SELECT COALESCE(SUM(tickets_booked), 0) AS sold
         FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'`,
        [id],
      );
      const sold = Number(soldResult.rows[0].sold);

      newAvailable = total_seats - sold;
      if (newAvailable < 0) {
        throw new AppError(
          400,
          `Total seats cannot be less than ${sold} tickets already sold`,
        );
      }
    }

    // Build the SET clause from only the fields that were sent.
    // Column names are fixed here (never taken from the request),
    // and every value goes in as a $n parameter.
    const setClauses: string[] = [];
    const values: unknown[] = [];

    const addField = (column: string, value: unknown) => {
      values.push(value);
      setClauses.push(`${column} = $${values.length}`);
    };

    if (title !== undefined) addField("title", title);
    if (description !== undefined) addField("description", description);
    if (category !== undefined) addField("category", category);
    if (date !== undefined) addField("date", date);
    if (location !== undefined) addField("location", location);
    if (total_seats !== undefined) addField("total_seats", total_seats);
    if (price !== undefined) addField("price", price);
    if (newAvailable !== null) addField("available_seats", newAvailable);

    setClauses.push("updated_at = NOW()");
    values.push(id);

    const eventEdit = await client.query(
      `UPDATE events SET ${setClauses.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values,
    );

    await client.query("COMMIT");
    return eventEdit.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const deleteEventFromDB = async (id: string, userId: number) => {
  validateId(id);

  // Lock the event row so no new booking can be made between
  // checking for confirmed bookings and deleting the event.
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const found = await client.query(
      `SELECT organizer_id FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );

    if (found.rows.length === 0) {
      throw new AppError(404, "Event not found");
    }

    if (found.rows[0].organizer_id !== userId) {
      throw new AppError(403, "You can only delete your own events");
    }

    const booked = await client.query(
      `SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1`,
      [id],
    );
    if (booked.rows.length > 0) {
      throw new AppError(
        400,
        "Cannot delete an event that has confirmed bookings",
      );
    }

    const removeEvent = await client.query(
      `DELETE FROM events WHERE id = $1`,
      [id],
    );

    await client.query("COMMIT");
    return removeEvent;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const eventService = {
  createEventIntoDB,
  getAllEventFromDB,
  getEventByIdFromDB,
  updateEventToDB,
  deleteEventFromDB,
};
