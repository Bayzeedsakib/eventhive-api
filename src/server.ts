import express from "express";
import app from "./app";
import config from "./Config/index";
import { InitDB } from "./db";

const main = async () => {
  InitDB();
  app.listen(config.port, () => {
    console.log(`The server is running on the port ${config.port}`);
  });
};

main();
