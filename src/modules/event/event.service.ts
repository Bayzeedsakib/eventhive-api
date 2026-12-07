import { pool } from "../../db";
import { IEvents } from "./event.interface";

const createEventIntoDB = async (payload: IEvents) => {
  const { title, description, category, date, location, total_seats, price } =
    payload;

  const event = await pool.query(
    `
        INSERT INTO events(title, description, category, date, location, total_seats, price) VALUES
        ($1,$2,$3,$4,$5,$6,$7) RETURNING *
        `,
    [title, description, category, date, location, total_seats, price],
  );
  return event.rows[0];
};

export const eventService = {
  createEventIntoDB,
};
