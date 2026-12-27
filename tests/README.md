# Tests

`node tests/plugin.test.js` runs the plugin against a stand-in for Stream Dock with the real audio helper. No sound card is needed: `SB_NULL=1` gives the helper silent devices.

On Linux build the helper first and point `SB_HELPER` at it:

    g++ -O1 -std=c++17 source/sbhelper.cpp -o /tmp/sbhelper -lpthread -ldl -lm
    SB_NULL=1 SB_HELPER=/tmp/sbhelper node tests/plugin.test.js

On Windows the shipped `bin/sbhelper.exe` is used.
