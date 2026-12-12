import {
  Button,
  buttonVariants,
  Checkbox,
  Field,
  Input,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@idcr/ui";
import { Plus } from "lucide-react";
import { Group } from "../frame";

const BUTTON_VARIANTS = [
  "default",
  "destructive",
  "outline",
  "secondary",
  "ghost",
  "link",
] as const;
const BUTTON_SIZES = ["default", "sm", "lg"] as const;

export function ButtonSection() {
  return (
    <>
      {BUTTON_SIZES.map((size) => (
        <Group key={size} label={`Size ${size}`}>
          {BUTTON_VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} size={size}>
              {variant}
            </Button>
          ))}
        </Group>
      ))}
      <Group label="Icon size">
        {BUTTON_VARIANTS.map((variant) => (
          <Button
            key={variant}
            variant={variant}
            size="icon"
            aria-label={`Add (${variant})`}
          >
            <Plus />
          </Button>
        ))}
      </Group>
      <Group label="Disabled">
        {BUTTON_VARIANTS.map((variant) => (
          <Button key={variant} variant={variant} disabled>
            {variant}
          </Button>
        ))}
      </Group>
      <Group label="As a link (buttonVariants)">
        <a
          href="#button-heading"
          className={buttonVariants({ variant: "outline" })}
        >
          Link styled as a button
        </a>
      </Group>
      <Group label="Keyboard focus target">
        <Button data-catalog-focus>Focus me</Button>
      </Group>
    </>
  );
}

export function InputSection() {
  return (
    <div className="grid max-w-md gap-4">
      <Input aria-label="Default input" placeholder="Placeholder text" />
      <Input aria-label="Filled input" defaultValue="Filled value" />
      <Input aria-label="Disabled input" defaultValue="Disabled" disabled />
      <Input
        aria-label="Invalid input"
        defaultValue="Not an email"
        aria-invalid="true"
      />
    </div>
  );
}

export function TextareaSection() {
  return (
    <div className="grid max-w-md gap-4">
      <Textarea aria-label="Default textarea" placeholder="Write a message" />
      <Textarea
        aria-label="Disabled textarea"
        defaultValue="Disabled"
        disabled
      />
      <Textarea
        aria-label="Invalid textarea"
        defaultValue="Too short"
        aria-invalid="true"
      />
    </div>
  );
}

export function LabelSection() {
  return (
    <div className="grid max-w-md gap-2">
      <Label htmlFor="catalog-label-input">Label for an input</Label>
      <Input id="catalog-label-input" />
    </div>
  );
}

export function CheckboxSection() {
  return (
    <Group label="States">
      <Checkbox aria-label="Unchecked" />
      <Checkbox aria-label="Checked" defaultChecked />
      <Checkbox aria-label="Indeterminate" checked="indeterminate" />
      <Checkbox aria-label="Disabled" disabled />
      <Checkbox label="With a label" defaultChecked />
      <Checkbox label="Disabled with a label" disabled />
    </Group>
  );
}

export function SelectSection() {
  return (
    <div className="grid max-w-sm gap-4">
      <Select defaultValue="grace">
        <SelectTrigger aria-label="Choose a topic" data-catalog-open="select">
          <SelectValue placeholder="Choose a topic" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Doctrine</SelectLabel>
            <SelectItem value="grace">Grace</SelectItem>
            <SelectItem value="faith">Faith</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Life</SelectLabel>
            <SelectItem value="family">Family</SelectItem>
            <SelectItem value="work" disabled>
              Work (disabled)
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      <Select>
        <SelectTrigger aria-label="Placeholder select">
          <SelectValue placeholder="Nothing selected" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="one">One</SelectItem>
        </SelectContent>
      </Select>
      <Select disabled defaultValue="one">
        <SelectTrigger aria-label="Disabled select">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="one">Disabled select</SelectItem>
        </SelectContent>
      </Select>
      <Select>
        <SelectTrigger aria-label="Invalid select" aria-invalid="true">
          <SelectValue placeholder="Invalid select" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="one">One</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function FieldSection() {
  return (
    <div className="grid max-w-md gap-4">
      <Field label="Name" htmlFor="catalog-field-name" hint="As on your ID.">
        <Input id="catalog-field-name" />
      </Field>
      <Field
        label="Email"
        htmlFor="catalog-field-email"
        requiredToPublish
        requiredMarkLabel="Required"
        error="Enter a valid email address."
      >
        <Input
          id="catalog-field-email"
          defaultValue="not-an-email"
          aria-invalid="true"
        />
      </Field>
    </div>
  );
}
