import { useRef, useState, type ReactNode } from "react";
import { Popover } from "radix-ui";
import {
  ArrowLeft,
  CircleUserRound,
  LogIn,
  LogOut,
  Settings,
} from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";

export default function Profile({
  session,
  ready,
  demo,
  canLogin,
  access,
  activeFilter,
  open,
  onOpenChange,
  login,
  logout,
  settings,
  children,
}: {
  session: Session | null;
  ready: boolean;
  demo: boolean;
  canLogin: boolean;
  access?: "allowed" | "denied" | "error";
  activeFilter: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  login: () => void;
  logout: () => void;
  settings: () => void;
  children: ReactNode;
}) {
  const [showMenu, setShowMenu] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const user = session?.user;
  const name = user?.user_metadata?.full_name;
  const displayName =
    typeof name === "string" && name.trim() ? name : "আমার প্রোফাইল";
  function choose(action: () => void) {
    setShowMenu(false);
    action();
  }
  return (
    <>
      <Popover.Root open={showMenu} onOpenChange={setShowMenu}>
        <Popover.Trigger asChild>
          <Button
            ref={trigger}
            className="profile-trigger"
            aria-label="প্রোফাইল"
            title="প্রোফাইল"
          >
            <CircleUserRound />
            <span className="profile-label">প্রোফাইল</span>
            {(user || activeFilter) && <i />}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="profile-menu"
            sideOffset={8}
            align="end"
            aria-label="প্রোফাইল মেনু"
            collisionPadding={12}
          >
            {user ? (
              <Button onClick={() => choose(() => onOpenChange(true))}>
                <CircleUserRound /> আমার প্রোফাইল
              </Button>
            ) : (
              <Button
                disabled={!canLogin || !ready}
                onClick={() => choose(login)}
              >
                <LogIn /> সাইন ইন
              </Button>
            )}
            {demo && <small>স্থানীয় ডেমোতে সাইন ইন বন্ধ আছে।</small>}
            <Button onClick={() => choose(settings)}>
              <Settings /> সেটিংস
            </Button>
            {user && (
              <Button onClick={() => choose(logout)}>
                <LogOut /> সাইন আউট
              </Button>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Dialog open={!!user && open} onOpenChange={onOpenChange}>
        <DialogContent
          fullScreen
          className="profile-screen"
          aria-describedby={undefined}
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <div className="profile-body">
            <header>
              <DialogClose asChild>
                <Button>
                  <ArrowLeft /> ফিরে যান
                </Button>
              </DialogClose>
              <DialogTitle>আমার প্রোফাইল</DialogTitle>
              <Button onClick={logout}>
                <LogOut /> সাইন আউট
              </Button>
            </header>
            <section>
              <CircleUserRound className="account-icon" />
              <h2>{displayName}</h2>
              <p>{user?.email}</p>
              <small role="status">
                {access === "allowed"
                  ? "সংবাদ প্রকাশের অনুমতি আছে"
                  : access === "denied"
                    ? "পাঠক অ্যাকাউন্ট · প্রকাশের অনুমতি নেই"
                    : access === "error"
                      ? "প্রকাশের অনুমতি যাচাই করা যায়নি।"
                      : "প্রকাশের অনুমতি যাচাই করা হচ্ছে…"}
              </small>
              <Button className="profile-settings" onClick={settings}>
                <Settings /> সেটিংস
              </Button>
            </section>
            {children}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
