import { Typography } from "@src/components/ui/typography";
import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@idcr/ui";
import type { ReactNode } from "react";

export interface Field {
  readonly name: string;
  readonly inputId: string;
  readonly required: boolean;
  readonly type: string;
  readonly values: string[];
  readonly placeholder: string;
}

/**
 * Renders a short text input field
 */
export function getShortTextInput(data: Field) {
  return (
    <div key={data.inputId} className="space-y-2">
      <Label htmlFor={data.inputId}>{data.name}</Label>
      <Input
        id={data.inputId}
        required={data.required}
        name={data.inputId}
        type="text"
        autoComplete="given-name"
        placeholder={data.placeholder}
        className="bg-background"
      />
    </div>
  );
}

/**
 * Renders an email input field
 */
export function getEmailInput(data: Field) {
  return (
    <div key={data.inputId} className="space-y-2">
      <Label htmlFor={data.inputId}>{data.name}</Label>
      <Input
        id={data.inputId}
        required={data.required}
        name={data.inputId}
        type="email"
        autoComplete="email"
        pattern="[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}"
        placeholder={data.placeholder}
        className="bg-background"
      />
    </div>
  );
}

/**
 * Renders a long text (textarea) input field
 */
export function getLongTextInput(data: Field) {
  return (
    <div className="col-span-full" key={data.inputId}>
      <Label htmlFor={data.inputId}>{data.name}</Label>
      <Textarea
        id={data.inputId}
        required={data.required}
        name={data.inputId}
        rows={4}
        placeholder={data.placeholder}
        className="bg-background resize-none mt-2"
      />
    </div>
  );
}

/**
 * Renders a dropdown field backed by @idcr/ui Select
 */
export function getDropdownField(
  data: Field,
  onChange?: (value: string) => void,
) {
  return (
    <div key={data.inputId} className="space-y-2">
      <Label htmlFor={data.inputId}>{data.name}</Label>
      <Select
        name={data.inputId}
        required={data.required}
        onValueChange={onChange}
      >
        <SelectTrigger id={data.inputId}>
          <SelectValue placeholder={data.placeholder} />
        </SelectTrigger>
        <SelectContent>
          {data.values.filter(Boolean).map((value) => (
            <SelectItem key={value} value={value}>
              {value}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * Processes text with highlight tags into styled components
 */
export function getTextWithHighlights(text: string): (string | ReactNode)[] {
  const styledText = text.split(/<highlight>(.*?)<\/highlight>/g);

  const result: (string | ReactNode)[] = [];

  styledText.forEach((value) => {
    if (value.includes("@")) {
      result.push(
        <span
          key={value}
          className="inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-sm font-medium text-primary ring-1 ring-inset ring-primary/20"
        >
          {value}
        </span>,
      );
    } else {
      result.push(
        <Typography component="span" variant="body1" key={value}>
          {value}
        </Typography>,
      );
    }
  });

  return result;
}
