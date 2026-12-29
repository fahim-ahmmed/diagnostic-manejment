// ইনভয়েস টেমপ্লেটের ডিফল্ট নিবন্ধন (এই ফাইল ইমপোর্ট করলেই registerTemplateDefault চলে)
import { registerTemplateDefault } from "../templates/registry.js";
import { DEFAULT_INVOICE_TEMPLATE } from "./template-config.js";

registerTemplateDefault("invoice", DEFAULT_INVOICE_TEMPLATE);
