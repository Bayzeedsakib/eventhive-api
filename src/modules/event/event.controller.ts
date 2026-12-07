import { Request, Response } from "express";
import { eventService } from "./event.service";
import sendResponse from "../../utils/sendResponse";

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
  const result = await eventService.getAllEventFromDB();

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Events retrieved successfully",
    data: result.rows,
  });
};
export const eventController = {
  createEvent,
  getAllEvent,
};
