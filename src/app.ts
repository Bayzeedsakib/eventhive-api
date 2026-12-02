import express, { request, type Application } from "express";
import globalErrorHandler from "./middleware/globalerrorHandler";

const app: Application = express();

app.use(express.json());

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(globalErrorHandler);

export default app;
