import { memo } from "react";
import { MacDock } from "./dock/MacDock";

export const Dock = memo(function Dock() {
  return <MacDock />;
});
