import mongoose from "mongoose";
import { notFound } from "./errors.js";

export function assertObjectId(id, code = "not_found") {
  if (!mongoose.isValidObjectId(id)) throw notFound(code);
  return id;
}
