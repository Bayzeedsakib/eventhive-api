import { Request, Response } from "express";
import { eventService } from "./event.service";
import sendResponse from "../../utils/sendResponse";

const createEvent = async (req: Request, res: Response) => {
  // console.log({ hmm: req.user?.id });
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
  // console.log({ id: req.params }, { body: req.body }, { userId: req.user?.id });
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
    data: result,
  });
};

const deleteEvent = async (req: Request, res: Response) => {
  const { id } = req.params;
  await eventService.deleteEventFromDB(id as string, req.user!.id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event deleted successfully",
    data: null,
  });
};
export const eventController = {
  createEvent,
  getAllEvent,
  getEventById,
  updateEvent,
  deleteEvent,
};
