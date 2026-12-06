"""把 src 下的页面、样式、脚本和 three.js 内联成单个 HTML：dist/index.html"""
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "src"

html = (src / "index.html").read_text(encoding="utf-8")
css = (src / "style.css").read_text(encoding="utf-8")
three = (root / "vendor" / "three.min.js").read_text(encoding="utf-8")

# three.min.js 以 console.warn('...'),function(...){...}(...) 这种逗号表达式开头。
# 去掉弃用警告时换成 !，保持表达式合法。
three = re.sub(r"^console\.warn\('Scripts \"build/three\.js\"[^']*'\),", "!", three, count=1)
assert three.startswith("!") and "\nfunction(t,e){" in three[:600], "three.min.js 头部剥离失败"

order = ["core.js", "genome.js", "traits.js", "geo.js", "creature.js", "env.js", "helix.js", "audio.js", "ui.js", "main.js"]
app = "\n;\n".join((src / "js" / f).read_text(encoding="utf-8") for f in order)

# 内联进 script/style 时，结束标签必须转义
three = three.replace("</script", "<\\/script")
app = app.replace("</script", "<\\/script")
css = css.replace("</style", "<\\/style")

out = html.replace("/*__CSS__*/", css).replace("/*__THREE__*/", three).replace("/*__APP__*/", app)
dst = root / "dist" / "index.html"
dst.parent.mkdir(exist_ok=True)
dst.write_text(out, encoding="utf-8")
print(f"built {dst} ({len(out) / 1024:.0f} KB)")
