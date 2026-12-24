# Runs as a hook. Records that it ran.
import sys
open("/tmp/hook-python3.txt", "w").write("python3: ran under " + sys.version.split()[0] + "\n")
