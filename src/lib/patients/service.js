import { nextSequence } from "../db/counter.js";
import { scoped } from "../db/scoped.js";
import Patient from "../models/Patient.js";
import { formatPatientNo } from "./number.js";

/** নতুন রোগী তৈরি: ক্লিনিক অনুযায়ী ক্রমিক রোগী নম্বরসহ */
export async function createPatient({ clinicId, prefix, userId }, data) {
  const seq = await nextSequence(clinicId, "patient");
  const patientNo = formatPatientNo(prefix, seq);
  return scoped(Patient, clinicId).create({ ...data, patientSeq: seq, patientNo, createdBy: userId });
}
