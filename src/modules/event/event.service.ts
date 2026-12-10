import { pool } from "../../config/db";
import AppError from "../../utils/AppError";
import validateId from "../../utils/validateId";
import { MAX_INT, MAX_PRICE } from "../../utils/limits";
import { IEvents } from "./event.interface";

const createEventIntoDB = async (payload: IEvents, organizerId: number) => {
  if (!payload || typeof payload !== "object") {
    throw new AppError(400, "Validation failed. Requirement missing");
  }

  const { title, description, category, date, location, total_seats, price } =
    payload;

  //   console.log(payload);

  if (
    typeof title !== "string" ||
    title.trim() === "" ||
    typeof description !== "string" ||
    description.trim() === "" ||
    typeof category !== "string" ||
    category.trim() === "" ||
    typeof date !== "string" ||
    date.trim() === "" ||
    typeof location !== "string" ||
    location.trim() === ""
  ) {
    throw new AppError(400, "Each requirement must be non empty string");
  }

  if (isNaN(new Date(date).getTime())) {
    throw new AppError(400, "Invalid date");
  }
  //   console.log(payload);

  if (!Number.isInteger(total_seats) || total_seats <= 0) {
    throw new AppError(
      400,
      "Total seats must be a whole number greater than 0",
    );
  }

  if (total_seats > MAX_INT) {
    throw new AppError(400, "Total seats is too large");
  }

  if (typeof price !== "number" || price < 0) {
    throw new AppError(400, "Invalid price tag");
  }

  if (price > MAX_PRICE) {
    throw new AppError(400, `Price cannot be more than ${MAX_PRICE}`);
  }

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
    title !== undefined &&
    (typeof title !== "string" || title.trim() === "")
  ) {
    throw new AppError(400, "Title must be a non empty string");
  }

  if (
    description !== undefined &&
    (typeof description !== "string" || description.trim() === "")
  ) {
    throw new AppError(400, "Description must be a non empty string");
  }

  if (
    category !== undefined &&
    (typeof category !== "string" || category.trim() === "")
  ) {
    throw new AppError(400, "Category must be a non empty string");
  }

  if (
    location !== undefined &&
    (typeof location !== "string" || location.trim() === "")
  ) {
    throw new AppError(400, "Location must be a non empty string");
  }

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

  if (date !== undefined) {
    if (
      typeof date !== "string" ||
      date.trim() === "" ||
      isNaN(new Date(date).getTime())
    ) {
      throw new AppError(400, "Invalid date");
    }
  }
  if (price !== undefined && (typeof price !== "number" || price < 0)) {
    throw new AppError(400, "Invalid price tag");
  }

  if (price !== undefined && price > MAX_PRICE) {
    throw new AppError(400, `Price cannot be more than ${MAX_PRICE}`);
  }

  if (
    total_seats !== undefined &&
    (!Number.isInteger(total_seats) || total_seats <= 0)
  ) {
    throw new AppError(
      400,
      "Total seats must be a whole number greater than 0",
    );
  }

  if (total_seats !== undefined && total_seats > MAX_INT) {
    throw new AppError(400, "Total seats is too large");
  }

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
