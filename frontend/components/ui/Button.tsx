import type { ButtonHTMLAttributes } from "react";
import { type ButtonStyle, buttonClass } from "./button-styles";

type ButtonProps = ButtonStyle & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">;

export function Button({ variant, size, pill, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass({ variant, size, pill, className })} {...rest} />;
}
