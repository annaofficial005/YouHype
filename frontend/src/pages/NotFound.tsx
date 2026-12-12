import { Link } from "react-router-dom";
import { Empty } from "@/components/common";

export default function NotFound() {
  return <Empty testid="not-found" title="Page not found" body="This page doesn't exist. Head back home to keep discovering."
    action={<Link to="/" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black" data-testid="not-found-home-link">Go home</Link>} />;
}
