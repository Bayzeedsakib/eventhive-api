import { Request, Response } from "express";
import { bookingService } from "./booking.service";
import sendResponse from "../../utils/sendResponse";

const createBooking = async (req: Request, res: Response) => {
  const result = await bookingService.createBookingIntoDB(
    req.body,
    req.user!.id,
  );
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Tickets booked succesfully",
    data: result,
  });
};

export const bookingController = {
  createBooking,
};
