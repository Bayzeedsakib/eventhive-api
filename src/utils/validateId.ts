import AppError from "./AppError";

const validateId = (id: string) => {
  const isDigitOnly = /^\d+$/.test(id);
  if (!isDigitOnly) {
    throw new AppError(400, "Only digits are allowed");
  }

  const idAsNumber = Number(id);
  if (idAsNumber <= 0 || idAsNumber > 2147483647) {
    throw new AppError(400, "Out of range");
  }
};

export default validateId;
