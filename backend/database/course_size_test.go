package database

import (
	"encoding/json"
	"flag"
	"math"
	"os"
	"strings"
	"testing"

	"github.com/aws/aws-sdk-go/service/dynamodb"
	"github.com/google/go-cmp/cmp"
)

var updateCourseSizes = flag.Bool("update", false, "update testdata/course_sizes.golden.json")

// dynamoItemSize estimates the size of a DynamoDB item. Attribute names and
// strings count their UTF-8 bytes. Booleans and nulls cost one byte each. Lists
// and maps add three bytes plus one byte per element to the size of their
// contents, including map keys. DynamoDB gives an approximate size for numbers.
// This estimate rounds up to one byte per pair of significant digits and adds
// one byte.
func dynamoItemSize(item map[string]*dynamodb.AttributeValue) int {
	size := 0
	for name, value := range item {
		size += len(name) + attributeValueSize(value)
	}
	return size
}

func attributeValueSize(v *dynamodb.AttributeValue) int {
	switch {
	case v.S != nil:
		return len(*v.S)
	case v.N != nil:
		return numberSize(*v.N)
	case v.BOOL != nil, v.NULL != nil:
		return 1
	case v.B != nil:
		return len(v.B)
	case v.L != nil:
		size := 3
		for _, elem := range v.L {
			size += 1 + attributeValueSize(elem)
		}
		return size
	case v.M != nil:
		size := 3
		for key, elem := range v.M {
			size += 1 + len(key) + attributeValueSize(elem)
		}
		return size
	case v.SS != nil:
		size := 0
		for _, s := range v.SS {
			size += len(*s)
		}
		return size
	case v.NS != nil:
		size := 0
		for _, n := range v.NS {
			size += numberSize(*n)
		}
		return size
	}
	return 0
}

func numberSize(n string) int {
	digits := strings.TrimLeft(n, "-")
	digits = strings.Replace(digits, ".", "", 1)
	digits = strings.Trim(digits, "0")
	return int(math.Ceil(float64(len(digits))/2)) + 1
}

type courseSizeFixture struct {
	Name   string `json:"name"`
	Course Course `json:"course"`
}

// TestCourseItemSize checks the size of each fixture as putCourse writes it.
// The frontend compares its estimates with these sizes.
// To update the sizes, run go test ./database -run TestCourseItemSize -update
func TestCourseItemSize(t *testing.T) {
	data, err := os.ReadFile("testdata/course_size_fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []courseSizeFixture
	if err := json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}

	got := map[string]int{}
	for _, f := range fixtures {
		course := f.Course
		course.Revision = CourseRevision("", &course)
		input, err := putCourseInput(&course, "", true)
		if err != nil {
			t.Fatal(err)
		}
		got[f.Name] = dynamoItemSize(input.Item)
		t.Logf("%s: %d bytes", f.Name, got[f.Name])
	}

	goldenPath := "testdata/course_sizes.golden.json"
	if *updateCourseSizes {
		out, err := json.MarshalIndent(got, "", "  ")
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(goldenPath, append(out, '\n'), 0644); err != nil {
			t.Fatal(err)
		}
		return
	}

	golden, err := os.ReadFile(goldenPath)
	if err != nil {
		t.Fatalf("read %s (run with -update to create): %v", goldenPath, err)
	}
	var want map[string]int
	if err := json.Unmarshal(golden, &want); err != nil {
		t.Fatal(err)
	}
	if diff := cmp.Diff(want, got); diff != "" {
		t.Errorf("stored item sizes changed (-want +got):\n%s\nRun: go test ./database -run TestCourseItemSize -update", diff)
	}
}

func TestDynamoItemSize(t *testing.T) {
	table := []struct {
		name string
		item map[string]*dynamodb.AttributeValue
		want int
	}{
		{name: "AsciiString", item: map[string]*dynamodb.AttributeValue{"name": {S: new("abc")}}, want: 4 + 3},
		{name: "MultibyteString", item: map[string]*dynamodb.AttributeValue{"n": {S: new("Kö")}}, want: 1 + 3},
		{name: "Number", item: map[string]*dynamodb.AttributeValue{"price": {N: new("1999")}}, want: 5 + 3},
		{name: "NumberTrailingZeros", item: map[string]*dynamodb.AttributeValue{"price": {N: new("2000")}}, want: 5 + 2},
		{name: "Null", item: map[string]*dynamodb.AttributeValue{"x": {NULL: new(true)}}, want: 1 + 1},
		{name: "EmptyList", item: map[string]*dynamodb.AttributeValue{"l": {L: []*dynamodb.AttributeValue{}}}, want: 1 + 3},
		{
			name: "MapInList",
			item: map[string]*dynamodb.AttributeValue{"l": {L: []*dynamodb.AttributeValue{
				{M: map[string]*dynamodb.AttributeValue{"id": {S: new("m1")}}},
			}}},
			want: 1 + 3 + 1 + (3 + 1 + 2 + 2),
		},
	}
	for _, tc := range table {
		t.Run(tc.name, func(t *testing.T) {
			if got := dynamoItemSize(tc.item); got != tc.want {
				t.Errorf("dynamoItemSize() = %d, want %d", got, tc.want)
			}
		})
	}
}
