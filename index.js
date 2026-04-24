const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const USER_ID = "johndoe_17091999";
const EMAIL_ID = "john.doe@college.edu";
const ROLL = "21CS1001";

const checkFormat = (str) => /^[A-Z]->[A-Z]$/.test(str);

function extractEdges(rawData) {
    let goodEdges = [];
    let badEntries = [];
    let dupes = [];
    let uniqueSet = new Set();
    let trackedDupes = new Set();

    rawData.forEach(item => {
        let val = item.trim();

        if (!checkFormat(val)) {
            badEntries.push(item);
            return;
        }

        let parts = val.split("->");
        let p = parts[0];
        let c = parts[1];
        
        if (p === c) {
            badEntries.push(item);
            return;
        }

        if (uniqueSet.has(val)) {
            if (!trackedDupes.has(val)) {
                dupes.push(val);
                trackedDupes.add(val);
            }
        } else {
            uniqueSet.add(val);
            goodEdges.push({ parent: p, child: c });
        }
    });

    return { goodEdges, badEntries, dupes };
}

function getConnectedComponents(edges) {
    let lead = {};

    const findLead = (node) => {
        if (!lead[node]) lead[node] = node;
        if (lead[node] !== node) lead[node] = findLead(lead[node]);
        return lead[node];
    };

    let uniqueNodes = new Set();
    edges.forEach(edge => {
        uniqueNodes.add(edge.parent);
        uniqueNodes.add(edge.child);
        
        let leadA = findLead(edge.parent);
        let leadB = findLead(edge.child);
        lead[leadA] = leadB;
    });

    let comps = {};
    uniqueNodes.forEach(n => {
        let root = findLead(n);
        if (!comps[root]) comps[root] = [];
        comps[root].push(n);
    });

    return comps;
}

const checkCycle = (startNode, graph) => {
    let visited = new Set();
    let stack = new Set();

    const explore = (curr) => {
        visited.add(curr);
        stack.add(curr);

        let neighbors = graph[curr] || [];
        for (let i = 0; i < neighbors.length; i++) {
            let n = neighbors[i];
            if (!visited.has(n)) {
                if (explore(n)) return true;
            } else if (stack.has(n)) {
                return true;
            }
        }
        stack.delete(curr);
        return false;
    };

    return explore(startNode);
};

function constructTree(nodesArray, edgesList) {
    let parentMap = {};
    let graph = {};

    nodesArray.forEach(n => graph[n] = []);

    edgesList.forEach(e => {
        let p = e.parent;
        let c = e.child;
        
        if (!nodesArray.includes(p) || !nodesArray.includes(c)) return;
        if (parentMap[c] !== undefined) return;

        parentMap[c] = p;
        graph[p].push(c);
    });

    let potentialRoots = nodesArray.filter(n => parentMap[n] === undefined);
    
    let cycleExists = false;
    let mainRoot;

    if (potentialRoots.length === 0) {
        cycleExists = true;
        mainRoot = [...nodesArray].sort()[0];
    } else {
        mainRoot = potentialRoots.sort()[0];
        cycleExists = checkCycle(mainRoot, graph);
    }

    if (cycleExists) {
        return { root: mainRoot, tree: {}, has_cycle: true };
    }

    const buildHierarchy = (node) => {
        let result = {};
        let kids = graph[node] || [];
        kids.forEach(k => {
            result[k] = buildHierarchy(k);
        });
        return result;
    };

    const treeData = {};
    treeData[mainRoot] = buildHierarchy(mainRoot);

    const getDepth = (node) => {
        let kids = graph[node] || [];
        if (kids.length === 0) return 1;
        let depths = kids.map(k => getDepth(k));
        return 1 + Math.max(...depths);
    };

    return { root: mainRoot, tree: treeData, depth: getDepth(mainRoot) };
}

app.get("/bfhl", (req, res) => {
    res.status(200).json({ operation_code: 1 });
});

app.post("/bfhl", (req, res) => {
    let reqData = req.body.data;

    if (!reqData || !Array.isArray(reqData)) {
        return res.status(400).json({ error: "data must be an array" });
    }

    let parsed = extractEdges(reqData);
    let comps = getConnectedComponents(parsed.goodEdges);

    let nodeCompMap = {};
    Object.keys(comps).forEach(root => {
        comps[root].forEach(n => {
            nodeCompMap[n] = root;
        });
    });

    let allTrees = [];

    Object.keys(comps).forEach(root => {
        let compNodes = comps[root];
        let relevantEdges = parsed.goodEdges.filter(e => 
            nodeCompMap[e.parent] === root && nodeCompMap[e.child] === root
        );
        allTrees.push(constructTree(compNodes, relevantEdges));
    });

    allTrees.sort((a, b) => {
        if (a.has_cycle && !b.has_cycle) return 1;
        if (!a.has_cycle && b.has_cycle) return -1;
        return a.root.localeCompare(b.root);
    });

    let validTrees = allTrees.filter(t => !t.has_cycle);
    let cycleCount = allTrees.filter(t => t.has_cycle).length;

    let maxRoot = "";
    if (validTrees.length > 0) {
        validTrees.sort((a, b) => {
            if (b.depth !== a.depth) return b.depth - a.depth;
            return a.root.localeCompare(b.root);
        });
        maxRoot = validTrees[0].root;
    }

    // sending back response
    res.json({
        user_id: USER_ID,
        email_id: EMAIL_ID,
        college_roll_number: ROLL,
        hierarchies: allTrees,
        invalid_entries: parsed.badEntries,
        duplicate_edges: parsed.dupes,
        summary: {
            total_trees: validTrees.length,
            total_cycles: cycleCount,
            largest_tree_root: maxRoot,
        },
    });
});

app.listen(3000, () => console.log("API running on port 3000"));