import type { HTMLAttributes } from "react";
import { type CardStyle, cardClass } from "./card-styles";

type CardTag = "section" | "article" | "div" | "li" | "aside" | "figure" | "header";

interface CardProps extends CardStyle, Omit<HTMLAttributes<HTMLElement>, "className"> {
  as?: CardTag;
}

/** A rounded paper card with a soft clay shadow. */
export function Card({ as: Tag = "section", tone, padding, interactive, className, ...rest }: CardProps) {
  return <Tag className={cardClass({ tone, padding, interactive, className })} {...rest} />;
}
