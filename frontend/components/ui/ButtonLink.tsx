import Link from "next/link";
import type { ComponentProps } from "react";
import { type ButtonStyle, buttonClass } from "./button-styles";

type ButtonLinkProps = ButtonStyle & Omit<ComponentProps<typeof Link>, "className">;

/** A link that looks like a button. */
export function ButtonLink({ variant, size, pill, className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClass({ variant, size, pill, className })} {...rest} />;
}
