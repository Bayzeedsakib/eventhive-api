import { pool } from "../../db";
import AppError from "../../utils/AppError";
import validateId from "../../utils/validateId";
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

  if (typeof price !== "number" || price < 0) {
    throw new AppError(400, "Invalid price tag");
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

  if (
    total_seats !== undefined &&
    (!Number.isInteger(total_seats) || total_seats <= 0)
  ) {
    throw new AppError(400, "Seats unavailable");
  }

  const eventEdit = await pool.query(
    `
     UPDATE events SET
    title = COALESCE($1,title),
    description = COALESCE($2, description),
    category = COALESCE($3,category),
    date = COALESCE($4, date),
    location = COALESCE($5, location),
    total_seats = COALESCE($6, total_seats),
    price = COALESCE($7, price)
    where id = $8 RETURNING *
    
    `,
    [
      title ?? null,
      description ?? null,
      category ?? null,
      date ?? null,
      location ?? null,
      total_seats ?? null,
      price ?? null,
      id,
    ],
  );

  return eventEdit;
};
export const eventService = {
  createEventIntoDB,
  getAllEventFromDB,
  getEventByIdFromDB,
  updateEventToDB,
};
