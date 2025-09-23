import React from "react";
import { Toaster } from "@/components/ui/sonner";
import Visualizer from "./components/visualizer";

export function App() {
  return (
    <div className="bg-gray-900 min-h-screen">
      <Toaster />
      <Visualizer />
    </div>
  );
}
