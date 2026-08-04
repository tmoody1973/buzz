import { EditorContent, type Editor, useEditor } from "@tiptap/react";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import {
  Bold,
  Code2,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
  Table2,
} from "lucide-react";
import * as React from "react";
import { Markdown as TiptapMarkdown } from "tiptap-markdown";

import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";

type ChannelCanvasEditorProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

type ToolbarButtonProps = {
  active?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
};

type CanvasEditorActiveStates = {
  bold: boolean;
  italic: boolean;
  bulletList: boolean;
  orderedList: boolean;
  blockquote: boolean;
  codeBlock: boolean;
  heading1: boolean;
  heading2: boolean;
};

function getActiveStates(editor: Editor): CanvasEditorActiveStates {
  return {
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    bulletList: editor.isActive("bulletList"),
    orderedList: editor.isActive("orderedList"),
    blockquote: editor.isActive("blockquote"),
    codeBlock: editor.isActive("codeBlock"),
    heading1: editor.isActive("heading", { level: 1 }),
    heading2: editor.isActive("heading", { level: 2 }),
  };
}

function ToolbarButton({
  active = false,
  disabled = false,
  label,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <Button
      aria-label={label}
      aria-pressed={active}
      className={cn(active && "bg-muted text-foreground")}
      disabled={disabled}
      onClick={onClick}
      size="icon-xs"
      title={label}
      type="button"
      variant="ghost"
    >
      {children}
    </Button>
  );
}

export function ChannelCanvasEditor({
  value,
  onChange,
  disabled = false,
  placeholder = "Write your canvas content in Markdown...",
}: ChannelCanvasEditorProps) {
  const lastAppliedValueRef = React.useRef(value);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          codeBlock: {
            HTMLAttributes: {
              spellcheck: "false",
            },
          },
          link: false,
        }),
        Link.configure({
          autolink: true,
          linkOnPaste: true,
          openOnClick: false,
          protocols: ["buzz"],
          HTMLAttributes: {
            class:
              "text-primary underline underline-offset-2 decoration-primary/60",
            rel: "noopener noreferrer",
          },
        }),
        Placeholder.configure({ placeholder }),
        TableKit.configure({
          table: {
            resizable: true,
          },
        }),
        TiptapMarkdown.configure({
          breaks: true,
          html: false,
          transformCopiedText: true,
          transformPastedText: true,
        }),
      ],
      content: value,
      editable: !disabled,
      immediatelyRender: false,
      onUpdate: ({ editor: currentEditor }) => {
        const markdown = getMarkdownFromEditor(currentEditor);
        lastAppliedValueRef.current = markdown;
        onChange(markdown);
      },
    },
    [],
  );

  const [activeStates, setActiveStates] =
    React.useState<CanvasEditorActiveStates | null>(() =>
      editor ? getActiveStates(editor) : null,
    );

  React.useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [disabled, editor]);

  React.useEffect(() => {
    if (!editor) return;
    if (value === lastAppliedValueRef.current) return;
    const currentMarkdown = getMarkdownFromEditor(editor);
    if (value === currentMarkdown) {
      lastAppliedValueRef.current = value;
      return;
    }

    lastAppliedValueRef.current = value;
    editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  React.useEffect(() => {
    if (!editor) {
      setActiveStates(null);
      return;
    }

    setActiveStates(getActiveStates(editor));
    const updateActiveStates = () => setActiveStates(getActiveStates(editor));
    editor.on("selectionUpdate", updateActiveStates);
    editor.on("transaction", updateActiveStates);
    return () => {
      editor.off("selectionUpdate", updateActiveStates);
      editor.off("transaction", updateActiveStates);
    };
  }, [editor]);

  const runCommand = React.useCallback(
    (command: (editor: Editor) => void) => {
      if (!editor || disabled) return;
      command(editor);
    },
    [disabled, editor],
  );

  const isDisabled = disabled || editor === null;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-border/70 bg-background",
        disabled && "opacity-70",
      )}
      data-testid="channel-canvas-editor"
    >
      <div className="flex flex-wrap items-center gap-1 border-border/70 border-b bg-muted/20 px-2 py-1.5">
        <ToolbarButton
          active={activeStates?.heading1}
          disabled={isDisabled}
          label="Heading 1"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleHeading({ level: 1 }).run(),
            )
          }
        >
          <Heading1 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.heading2}
          disabled={isDisabled}
          label="Heading 2"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleHeading({ level: 2 }).run(),
            )
          }
        >
          <Heading2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.bold}
          disabled={isDisabled}
          label="Bold"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleBold().run(),
            )
          }
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.italic}
          disabled={isDisabled}
          label="Italic"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleItalic().run(),
            )
          }
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.bulletList}
          disabled={isDisabled}
          label="Bullet list"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleBulletList().run(),
            )
          }
        >
          <List className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.orderedList}
          disabled={isDisabled}
          label="Numbered list"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleOrderedList().run(),
            )
          }
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.blockquote}
          disabled={isDisabled}
          label="Quote"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleBlockquote().run(),
            )
          }
        >
          <Quote className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={activeStates?.codeBlock}
          disabled={isDisabled}
          label="Code block"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor.chain().focus().toggleCodeBlock().run(),
            )
          }
        >
          <Code2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          disabled={isDisabled}
          label="Insert table"
          onClick={() =>
            runCommand((currentEditor) =>
              currentEditor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run(),
            )
          }
        >
          <Table2 className="h-3.5 w-3.5" />
        </ToolbarButton>
      </div>
      <EditorContent
        aria-label="Canvas content"
        className="min-h-48 text-sm [&_.ProseMirror]:min-h-48 [&_.ProseMirror]:p-3 [&_.ProseMirror]:outline-none [&_.ProseMirror_blockquote]:border-border [&_.ProseMirror_blockquote]:border-l-2 [&_.ProseMirror_blockquote]:pl-3 [&_.ProseMirror_code]:rounded [&_.ProseMirror_code]:bg-muted [&_.ProseMirror_code]:px-1 [&_.ProseMirror_h1]:font-semibold [&_.ProseMirror_h1]:text-2xl [&_.ProseMirror_h2]:font-semibold [&_.ProseMirror_h2]:text-xl [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-6 [&_.ProseMirror_pre]:overflow-x-auto [&_.ProseMirror_pre]:rounded-lg [&_.ProseMirror_pre]:bg-muted [&_.ProseMirror_pre]:p-3 [&_.ProseMirror_table]:w-full [&_.ProseMirror_table]:border-collapse [&_.ProseMirror_td]:border [&_.ProseMirror_td]:border-border [&_.ProseMirror_td]:p-2 [&_.ProseMirror_th]:border [&_.ProseMirror_th]:border-border [&_.ProseMirror_th]:bg-muted [&_.ProseMirror_th]:p-2 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-6"
        editor={editor}
      />
    </div>
  );
}

function getMarkdownFromEditor(editor: Editor): string {
  // biome-ignore lint/suspicious/noExplicitAny: tiptap-markdown storage is untyped
  const storage = (editor.storage as any).markdown as
    | { getMarkdown?: () => string }
    | undefined;
  if (storage?.getMarkdown) {
    let markdown = storage.getMarkdown();
    markdown = markdown.replace(/\\\n/g, "\n");
    markdown = markdown.replace(/\\([`*\\~[\]_])/g, "$1");
    return markdown;
  }

  return editor.state.doc.textContent;
}
