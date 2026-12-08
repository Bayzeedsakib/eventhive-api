import { Request, Response } from "express";
import { eventService } from "./event.service";
import sendResponse from "../../utils/sendResponse";
import { pool } from "../../db";
import { IEvents } from "./event.interface";

const createEvent = async (req: Request, res: Response) => {
  const result = await eventService.createEventIntoDB(req.body, req.user!.id);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Event created successfully",
    data: result,
  });
};

const getAllEvent = async (req: Request, res: Response) => {
  const result = await eventService.getAllEventFromDB(req.query.search);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Events retrieved successfully",
    data: result,
  });
};

const getEventById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await eventService.getEventByIdFromDB(id as string);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event retrieved successfully",
    data: result,
  });
};

const updateEvent = async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await eventService.updateEventToDB(
    id as string,
    req.body,
    req.user!.id,
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event updated successfully",
    data: result.rows[0],
  });
};
export const eventController = {
  createEvent,
  getAllEvent,
  getEventById,
  updateEvent,
};
