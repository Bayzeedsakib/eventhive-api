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
    message: "Tickets booked successfully",
    data: result,
  });
};

const getMyBookings = async (req: Request, res: Response) => {
  const result = await bookingService.getMyBookingsFromDB(req.user!.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Bookings retrieved successfully",
    data: result,
  });
};

const cancelBooking = async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await bookingService.cancelBookingInDB(
    id as string,
    req.user!.id,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Booking cancelled successfully",
    data: result,
  });
};

export const bookingController = {
  createBooking,
  getMyBookings,
  cancelBooking,
};
