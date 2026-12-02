import { createContext, useContext } from "react";
/** True inside any dialog: pickers render their result list in-flow so a scrolling dialog never clips it. */
export const InDialogContext = createContext(false);
export const useInDialog = () => useContext(InDialogContext);
