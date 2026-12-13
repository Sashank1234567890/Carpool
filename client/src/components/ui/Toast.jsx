import { Toaster, toast } from "sonner";
import { useUiStore } from "../../store/uiStore.js";

export function ToastProvider() {
    const theme = useUiStore((s) => s.theme);
    return (
        <Toaster
            position="top-right"
            richColors
            theme={theme === "dark" ? "dark" : theme === "light" ? "light" : "system"}
        />
    );
}

export { toast };
