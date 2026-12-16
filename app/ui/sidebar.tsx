"use client";

import { useEffect, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import { Button } from "./button";
import {
  Dialog as Sheet,
  DialogTrigger as SheetTrigger,
  DialogClose as SheetClose,
  DialogPortal as SheetPortal,
  DialogOverlay as SheetOverlay,
  DialogTitle as SheetTitle,
} from "./dialog";

// The masthead stays inline on desktop and moves into a modal sheet on mobile.
export function Sidebar({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const mobile = window.matchMedia("(max-width: 820px)");
    const closeOnDesktop = () => {
      if (!mobile.matches) onOpenChange(false);
    };
    mobile.addEventListener("change", closeOnDesktop);
    return () => mobile.removeEventListener("change", closeOnDesktop);
  }, [open, onOpenChange]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button className="sidebar-trigger" aria-label="মেনু খুলুন">
          <Menu />
        </Button>
      </SheetTrigger>
      {!open && children}
      <SheetPortal>
        <SheetOverlay className="sidebar-overlay" />
        <SheetPrimitive.Content
          data-slot="sidebar"
          data-mobile="true"
          className="mobile-sidebar"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            // Keep focus on the search field or the newly opened dialog.
            if (document.activeElement !== document.body)
              event.preventDefault();
          }}
        >
          <header data-slot="sidebar-header">
            <SheetTitle>মেনু</SheetTitle>
            <SheetClose asChild>
              <Button aria-label="মেনু বন্ধ করুন">
                <X />
              </Button>
            </SheetClose>
          </header>
          <div data-slot="sidebar-content">{children}</div>
        </SheetPrimitive.Content>
      </SheetPortal>
    </Sheet>
  );
}
