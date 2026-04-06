import subprocess

print("Running esbuild...")
subprocess.run(["node", "esbuild.config.mjs", "--production"])

print("Running vsce package...")
p = subprocess.Popen(["npx.cmd", "@vscode/vsce", "package", "--no-dependencies"],
                     stdin=subprocess.PIPE,
                     stdout=subprocess.PIPE,
                     stderr=subprocess.PIPE,
                     text=True,
                     shell=True)

out, err = p.communicate(input="y\n" * 10)
print("STDOUT:", out)
print("STDERR:", err)
print("RC:", p.returncode)
