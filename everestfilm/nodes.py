import bpy
images={}

class Nodes:
    """Builds a node tree from nested calls instead of wires."""

    def __init__(self, tree):
        self.tree = tree
        tree.nodes.clear()

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif value is not None:
            if socket.type == "RGBA" and len(value) == 3:
                value = (*value, 1)
            socket.default_value = value

    def node(self, kind, out=0, settings=None, **inputs):
        n = self.tree.nodes.new("ShaderNode" + kind)
        for k, v in (settings or {}).items():
            setattr(n, k, v)
        for k, v in inputs.items():
            k = k.replace("_", " ")
            self.put(n.inputs[int(k[1:])] if k[0] == "i" and k[1:].isdigit() else n.inputs[k], v)
        return n.outputs[out]

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.tree.nodes.new("ShaderNodeMath")
        n.operation, n.use_clamp = op, clamp
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.put(n.inputs[i], v)
        return n.outputs[0]

    def add(self, *v):
        out = v[0]
        for x in v[1:]:
            out = self.math("ADD", out, x)
        return out

    def mul(self, *v):
        out = v[0]
        for x in v[1:]:
            out = self.math("MULTIPLY", out, x)
        return out

    def sub(self, a, b):
        return self.math("SUBTRACT", a, b)

    def step(self, lo, hi, x, a=0.0, b=1.0):
        return self.node("MapRange", settings={"interpolation_type": "SMOOTHSTEP"},
                         Value=x, From_Min=lo, From_Max=hi, To_Min=a, To_Max=b)

    def vec(self, x, y, z=0.0):
        return self.node("CombineXYZ", X=x, Y=y, Z=z)

    def split(self, v, color=False):
        n = self.tree.nodes.new("ShaderNodeSeparateColor" if color else "ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], v)
        return n.outputs

    def scale(self, v, s):
        n = self.tree.nodes.new("ShaderNodeVectorMath")
        n.operation = "SCALE"
        self.put(n.inputs[0], v)
        self.put(n.inputs["Scale"], s)
        return n.outputs[0]

    def mix(self, t, a, b, blend="MIX"):
        n = self.tree.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", blend
        color = [s for s in n.inputs if s.type == "RGBA"]
        self.put(n.inputs[0], t)
        self.put(color[0], a)
        self.put(color[1], b)
        return next(s for s in n.outputs if s.type == "RGBA")

    def lerp(self, t, a, b):
        return self.add(self.mul(a, self.sub(1.0, t)), self.mul(b, t))

    def noise(self, v, scale, detail=4.0, rough=.55):
        return self.node("TexNoise", Vector=v, Scale=scale, Detail=detail, Roughness=rough)

    def image(self, name, v, box=False):
        return self.node("TexImage", settings={"image": images[name], "projection": "BOX" if box else "FLAT",
                                               **({"projection_blend": .3} if box else {})}, Vector=v)

    def bump(self, height, distance, strength=1.0, normal=None):
        return self.node("Bump", Height=height, Distance=distance, Strength=strength, Normal=normal)

    def attribute(self, name, out=2):
        return self.node("Attribute", out, {"attribute_name": name})


