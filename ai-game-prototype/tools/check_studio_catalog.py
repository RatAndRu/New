"""Static audit of Claude-Code-Game-Studios: catalog vs files, frontmatter presence."""
import glob, os, re, sys, yaml
REPO = sys.argv[1]
cat = yaml.safe_load(open(os.path.join(REPO, "studio-tests/catalog.yaml")))
skills = cat["skills"]
ok = fail = 0
problems = []
def check(cond, msg):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; problems.append(msg)
for s in skills:
    spec = os.path.join(REPO, s["spec"])
    check(os.path.exists(spec), f"spec missing: {s['name']} -> {s['spec']}")
    skill_md = os.path.join(REPO, ".claude/skills", s["name"], "SKILL.md")
    check(os.path.exists(skill_md), f"skill file missing: {s['name']}")
    if os.path.exists(skill_md):
        head = open(skill_md, encoding="utf-8").read(400)
        check(head.startswith("---") and "description:" in head, f"bad frontmatter: {s['name']}")
agents = glob.glob(os.path.join(REPO, ".claude/agents/*.md"))
for a in agents:
    head = open(a, encoding="utf-8").read(400)
    check(head.startswith("---") and "name:" in head and "description:" in head, f"bad agent frontmatter: {os.path.basename(a)}")
print(f"catalog skills: {len(skills)}  agent files on disk: {len(agents)}")
print(f"checks passed: {ok}  failed: {fail}")
for p in problems[:20]: print("  -", p)
