// Backwards-compatible entry point for the old runs-table upgrade.
require("./index").openDatabase().close();
