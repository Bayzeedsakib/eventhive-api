import app from "./app";
import config from "./config/env";
import { InitDB } from "./config/db";

const main = async () => {
  await InitDB();
  app.listen(config.port, () => {
    console.log(`The server is running on the port ${config.port}`);
  });
};

main();
