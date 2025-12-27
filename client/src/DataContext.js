// Import the React library and specific hooks we need from it.
import React, {
  createContext, // Function to create a new Context object.
  useContext,   // Hook to consume a Context value.
  useState,     // Hook to add state to a functional component.
  useCallback,  // Hook to memoize callback functions.
} from "react";

// Import PapaParse for parsing CSV text into JavaScript objects.
import Papa from "papaparse";

// Import PropTypes for runtime prop type checking.
import PropTypes from "prop-types";

// Create a new Context that will hold our shared data.
// Initial value is `null` until a Provider gives it a value.
const DataContext = createContext(null);

// Define the DataProvider component which will wrap parts of the app
// that need access to the shared data in this context.
export const DataProvider = ({ children }) => {
  // ---------------------------------------------------------------------------
  // Symbols (df_symbols) still loaded upfront (smallish)
  // ---------------------------------------------------------------------------

  // State to store all rows from df_symbols.csv once loaded.
  const [rows, setRows] = useState([]);

  // State flag indicating whether the symbols CSV is currently being loaded.
  const [loadingSymbols, setLoadingSymbols] = useState(false);

  // State to hold any error that occurs while loading the symbols CSV.
  const [symbolsError, setSymbolsError] = useState(null);

  // useEffect runs after the first render (and whenever dependencies change).
  // Here, the empty array dependency means "run once on mount".
  React.useEffect(() => {
    // Local flag to track whether the component has been unmounted.
    let cancelled = false;

    // Async function that fetches and parses df_symbols.csv.
    const loadSymbolsCsv = async () => {
      try {
        // Mark that symbol loading has started.
        setLoadingSymbols(true);

        // Fetch the CSV file from the public root at /df_symbols.csv.
        const res = await fetch("/df_symbols.csv");

        // If the HTTP response is not OK (status not 2xx), throw an error.
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        // Read the response body as text (raw CSV string).
        const text = await res.text();

        // Use PapaParse to convert the CSV text into an array of objects.
        const parsed = Papa.parse(text, {
          header: true,       // Treat the first row as column headers.
          dynamicTyping: true, // Automatically convert numeric-looking strings to numbers.
          skipEmptyLines: true, // Ignore completely empty rows.
        });

        // If PapaParse encountered any parsing errors, log them as a warning.
        if (parsed.errors.length) {
          console.warn("Symbols CSV parse errors:", parsed.errors);
        }

        // Only update state if the effect has not been cancelled (component not unmounted).
        if (!cancelled) {
          // Save the parsed data rows into state.
          setRows(parsed.data);

          // Mark that loading is finished.
          setLoadingSymbols(false);
        }
      } catch (err) {
        // If an error occurred and the effect has not been cancelled…
        if (!cancelled) {
          // Save the error object into state.
          setSymbolsError(err);

          // Mark that loading is finished (even though it failed).
          setLoadingSymbols(false);
        }
      }
    };

    // Immediately invoke the async loader function.
    loadSymbolsCsv();

    // Return a cleanup function that runs if the component is unmounted.
    // It sets `cancelled` to true so we avoid setting state on an unmounted component.
    return () => {
      cancelled = true;
    };
  }, []); // Empty dependency array => this effect runs only once on mount.

  // ---------------------------------------------------------------------------
  // Price data: loaded ON DEMAND per symbol
  // ---------------------------------------------------------------------------

  // priceCache: cache of price data by symbol.
  // Shape: { [symbol]: arrayOfOhlcvRows }
  const [priceCache, setPriceCache] = useState({});

  // priceLoading: tracks loading state per symbol.
  // Shape: { [symbol]: boolean }
  const [priceLoading, setPriceLoading] = useState({});

  // priceError: tracks error state per symbol.
  // Shape: { [symbol]: Error | null }
  const [priceError, setPriceError] = useState({});

  // Memoized function to load price data for a specific symbol.
  // It will only change when `priceCache` or `priceLoading` objects change.
  const loadPriceForSymbol = useCallback(
    async (symbol) => {
      // If no symbol was provided, do nothing.
      if (!symbol) return;

      // If we already have cached data for this symbol,
      // or we're already currently loading it, do nothing.
      if (priceCache[symbol] || priceLoading[symbol]) {
        return;
      }

      // Mark this symbol as loading by updating the priceLoading state.
      setPriceLoading((prev) => ({ ...prev, [symbol]: true }));

      // Clear any previous error for this symbol by setting it to null.
      setPriceError((prev) => ({ ...prev, [symbol]: null }));

      try {
        // Call the backend endpoint that returns rows for only this symbol.
        // We assume it returns JSON formatted data.
        const res = await fetch(
          `/api/price-data?symbol=${encodeURIComponent(symbol)}`
        );

        // If the HTTP response is not OK, throw an error with the status code.
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        // Parse the response body as JSON (array of price rows).
        const data = await res.json();

        // Expected shape of `data` is an array of objects:
        // [{ Date, Open, High, Low, Close, Volume, ... }, ...]
        // Update the priceCache with the new data for this symbol.
        setPriceCache((prev) => ({
          ...prev,        // Keep existing cached symbols.
          [symbol]: data, // Add/replace the entry for this symbol.
        }));
      } catch (err) {
        // Log a detailed error message to the console for debugging.
        console.error("Error loading price data for", symbol, err);

        // Store the error for this symbol so UI can react accordingly.
        setPriceError((prev) => ({
          ...prev,        // Keep other symbols' error states.
          [symbol]: err,  // Set error for this symbol.
        }));
      } finally {
        // In either success or failure, mark this symbol as no longer loading.
        setPriceLoading((prev) => ({
          ...prev,        // Keep other symbols' loading states.
          [symbol]: false, // End loading for this symbol.
        }));
      }
    },
    [priceCache, priceLoading] // Dependencies: when these change, recreate the callback.
  );

  // `value` is the object that will be provided to any consumers of this context.
  const value = {
    // Symbols data & state
    rows,
    loadingSymbols,
    symbolsError,

    // Price data & state (lazy-loaded, symbol-specific)
    priceCache,
    priceLoading,
    priceError,
    loadPriceForSymbol,
  };

  // Render the context provider with the constructed `value`,
  // wrapping any child components passed into DataProvider.
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

// Define the expected prop types for DataProvider.
DataProvider.propTypes = {
  // `children` must be a renderable React node and is required.
  children: PropTypes.node.isRequired,
};

// Custom hook that makes it easy for components to consume the DataContext.
export const useData = () => {
  // Retrieve the current context value (or null if not inside a provider).
  const ctx = useContext(DataContext);

  // If there is no provider above in the tree, throw an error to help debugging.
  if (!ctx) throw new Error("useData must be used inside a DataProvider");

  // Return the context value so the caller can use shared data and functions.
  return ctx;
};