import { Role } from "../../types";

export interface ISignup {
  name: string;
  email: string;
  password: string;
  role?: Role;
}
