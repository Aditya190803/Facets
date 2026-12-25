/**
 * Hooks barrel export
 *
 * Re-exports all custom hooks for cleaner imports
 */

export {
  useDebounce,
  useDebouncedCallback,
  useDebouncedCallbackAdvanced,
  useThrottledCallback,
} from "./useDebounce";
export { useIsMobile } from "./use-mobile";
export { useToast, toast } from "./use-toast";
export { useLocalStorage } from "./useLocalStorage";
export { useNewsState } from "./useNewsState";
export { useOnlineStatus } from "./useOnlineStatus";
export { useSearchHistory } from "./useSearchHistory";
export { useGlobalToastListener } from "./useGlobalToastListener";
export { useKeyboardShortcuts } from "./useKeyboardShortcuts";
export { useSearch } from "./useSearch";
export { useVerification } from "./useVerification";
export { useDashboardData } from "./useDashboardData";
