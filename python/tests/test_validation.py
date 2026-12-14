import copy

from validation import has_errors, validate


def codes(issues, level=None):
    return {i["code"] for i in issues if level is None or i["level"] == level}


def test_sample_has_no_errors(sample):
    issues = validate(*sample)
    assert not has_errors(issues)
    assert "length_assumed" in codes(issues, "info")


def test_detects_broken_inputs(sample):
    nodes, edges, groups = copy.deepcopy(sample)
    edges.append({"from_node": "C1-0", "to_node": "NOPE", "length": "5", "accessible": "1"})
    edges.append({"from_node": "C1-1", "to_node": "C1-2", "length": "0", "accessible": "1"})
    groups[0]["destination_node"] = groups[0]["origin_node"]
    groups[1]["group_size"] = ""
    groups[2]["departure_time"] = "abc"
    groups.append(dict(groups[3]))  # 같은 ID 중복
    nodes.append({"node_id": "LONELY", "floor": "1", "node_type": "classroom", "x": "0", "y": "30"})
    c = codes(validate(nodes, edges, groups))
    assert {"edge_unknown_node", "edge_length", "group_same_place", "group_size", "group_departure",
            "group_duplicate", "node_isolated"} <= c


def test_closed_stairs_make_group_unreachable(sample):
    nodes, edges, groups = copy.deepcopy(sample)
    for e in edges:  # 1↔2층 계단 둘 다 막기
        if {e["from_node"], e["to_node"]} in ({"SA1", "SA2"}, {"SB1", "SB2"}):
            e["accessible"] = "0"
    c = codes(validate(nodes, edges, groups))
    assert "group_no_path" in c and "graph_split" in c
