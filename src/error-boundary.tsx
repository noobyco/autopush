import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

// Copies of what studio.json holds. Older versions could store values here that
// the interface cannot show, and those would fail again on every start.
const workspaceCopies = ["chatRecords", "saved", "activeChat", "draft"];

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  reload = () => {
    workspaceCopies.forEach((key) => localStorage.removeItem(key));
    this.setState({ failed: false });
  };
  render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <main role="alert" className="text-foreground">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Something went wrong</EmptyTitle>
            <EmptyDescription>
              AutoPush could not show this screen. Your videos, chats and
              accounts are not deleted by reloading it.
            </EmptyDescription>
          </EmptyHeader>
          <Button onClick={this.reload}>Reload</Button>
        </Empty>
      </main>
    );
  }
}
